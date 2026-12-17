package com.subliinca.backend.service;

import com.subliinca.backend.Producto;
import com.subliinca.backend.ProductoRepository;
import jakarta.persistence.EntityManager;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.atomic.AtomicBoolean;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

@Service
public class ProductoCloudinaryMigrationService {

    private static final Logger log = LoggerFactory.getLogger(ProductoCloudinaryMigrationService.class);
    private static final String CLOUDINARY_PREFIX = "https://res.cloudinary.com/";

    private final ProductoRepository productoRepository;
    private final CloudinaryService cloudinaryService;
    private final TransactionTemplate transactionTemplate;
    private final EntityManager entityManager;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final AtomicBoolean enEjecucion = new AtomicBoolean(false);

    public ProductoCloudinaryMigrationService(
            ProductoRepository productoRepository,
            CloudinaryService cloudinaryService,
            TransactionTemplate transactionTemplate,
            EntityManager entityManager) {
        this.productoRepository = productoRepository;
        this.cloudinaryService = cloudinaryService;
        this.transactionTemplate = transactionTemplate;
        this.entityManager = entityManager;
    }

    public boolean estaEnEjecucion() {
        return enEjecucion.get();
    }

    public MigrationSummary migrarImagenesAProductosCloudinary() {
        if (!enEjecucion.compareAndSet(false, true)) {
            throw new IllegalStateException("Ya hay una migración a Cloudinary en ejecución.");
        }

        int productosRevisados = 0;
        int productosActualizados = 0;
        int imagenesMigradas = 0;
        int totalErrores = 0;
        List<String> errores = new ArrayList<>();

        try {
            List<Long> ids = productoRepository.findAllIds();
            int total = ids.size();
            log.info("Iniciando migración a Cloudinary para {} productos (procesamiento uno por uno).", total);

            for (int i = 0; i < total; i++) {
                Long id = ids.get(i);
                int indice = i + 1;
                productosRevisados++;

                try {
                    ProductMigrationResult resultado = migrarProductoIndividual(id);
                    if (resultado == null) {
                        log.warn("[{}/{}] Producto ID {} no encontrado, omitido.", indice, total, id);
                    } else if (resultado.modificado()) {
                        productosActualizados++;
                        imagenesMigradas += resultado.principalMigrada() + resultado.adicionalesMigradas();
                        log.info(
                                "[{}/{}] Producto ID {} migrado ({} principal + {} adicionales)",
                                indice,
                                total,
                                id,
                                resultado.principalMigrada(),
                                resultado.adicionalesMigradas());
                    } else {
                        log.info(
                                "[{}/{}] Producto ID {} omitido (sin imágenes Base64 pendientes)",
                                indice,
                                total,
                                id);
                    }
                } catch (Exception e) {
                    totalErrores++;
                    String detalle = "Producto ID " + id + ": " + e.getClass().getSimpleName() + " - " + e.getMessage();
                    errores.add(detalle);
                    log.error("[{}/{}] Error migrando {}: {}", indice, total, detalle, e);
                }
            }

            log.info(
                    "Migración a Cloudinary finalizada. Productos revisados: {}, productos actualizados: {}, imágenes migradas: {}, errores: {}",
                    productosRevisados,
                    productosActualizados,
                    imagenesMigradas,
                    totalErrores);

            return new MigrationSummary(
                    productosRevisados,
                    productosActualizados,
                    imagenesMigradas,
                    totalErrores,
                    errores);
        } finally {
            enEjecucion.set(false);
        }
    }

    private ProductMigrationResult migrarProductoIndividual(Long id) {
        return transactionTemplate.execute(status -> {
            Producto producto = productoRepository.findById(id).orElse(null);
            if (producto == null) {
                return null;
            }

            Map<String, String> cacheSubidas = new HashMap<>();
            int principalMigrada = 0;
            int adicionalesMigradas = 0;
            boolean modificado = false;

            try {
                String imagenActual = producto.getImagen();
                if (esDataUrlImagen(imagenActual)) {
                    String nuevaUrl = subirConCache(imagenActual, cacheSubidas);
                    producto.setImagen(nuevaUrl);
                    principalMigrada = 1;
                    modificado = true;
                }

                String galeriaRaw = producto.getGaleriaJson();
                String adicionalesRaw = producto.getImagenesAdicionales();

                boolean ambosIguales = Objects.equals(normalizarTexto(galeriaRaw), normalizarTexto(adicionalesRaw));
                if (ambosIguales) {
                    GalleryMigrationResult res = migrarCampoGaleria(galeriaRaw, cacheSubidas);
                    if (res.modificado()) {
                        producto.setGaleriaJson(res.jsonActualizado());
                        producto.setImagenesAdicionales(res.jsonActualizado());
                        adicionalesMigradas += res.cantidadMigrada();
                        modificado = true;
                    }
                } else {
                    GalleryMigrationResult resGaleria = migrarCampoGaleria(galeriaRaw, cacheSubidas);
                    if (resGaleria.modificado()) {
                        producto.setGaleriaJson(resGaleria.jsonActualizado());
                        adicionalesMigradas += resGaleria.cantidadMigrada();
                        modificado = true;
                    }
                    GalleryMigrationResult resAdicionales = migrarCampoGaleria(adicionalesRaw, cacheSubidas);
                    if (resAdicionales.modificado()) {
                        producto.setImagenesAdicionales(resAdicionales.jsonActualizado());
                        adicionalesMigradas += resAdicionales.cantidadMigrada();
                        modificado = true;
                    }
                }

                if (modificado) {
                    productoRepository.saveAndFlush(producto);
                }
            } catch (IOException e) {
                throw new RuntimeException("Error subiendo imagen a Cloudinary: " + e.getMessage(), e);
            } finally {
                entityManager.clear();
            }

            return new ProductMigrationResult(modificado, principalMigrada, adicionalesMigradas);
        });
    }

    private GalleryMigrationResult migrarCampoGaleria(String raw, Map<String, String> cacheSubidas) throws IOException {
        if (raw == null || raw.isBlank()) {
            return new GalleryMigrationResult(false, raw, 0);
        }
        String trimmed = raw.trim();
        if ("[]".equals(trimmed) || esUrlCloudinary(trimmed)) {
            return new GalleryMigrationResult(false, raw, 0);
        }

        if (trimmed.startsWith("[")) {
            List<String> items = objectMapper.readValue(trimmed, new TypeReference<List<String>>() {});
            if (items == null || items.isEmpty()) {
                return new GalleryMigrationResult(false, raw, 0);
            }
            List<String> actualizados = new ArrayList<>(items.size());
            boolean cambio = false;
            int migradas = 0;

            for (String item : items) {
                if (item == null || item.isBlank()) {
                    continue;
                }
                String itemTrimmed = item.trim();
                if (esUrlCloudinary(itemTrimmed)) {
                    actualizados.add(itemTrimmed);
                } else if (esDataUrlImagen(itemTrimmed)) {
                    boolean yaSubida = cacheSubidas.containsKey(itemTrimmed);
                    String url = subirConCache(itemTrimmed, cacheSubidas);
                    actualizados.add(url);
                    cambio = true;
                    if (!yaSubida) {
                        migradas++;
                    }
                } else {
                    actualizados.add(itemTrimmed);
                }
            }

            if (!cambio) {
                return new GalleryMigrationResult(false, raw, 0);
            }
            return new GalleryMigrationResult(true, objectMapper.writeValueAsString(actualizados), migradas);
        }

        if (esDataUrlImagen(trimmed)) {
            boolean yaSubida = cacheSubidas.containsKey(trimmed);
            String url = subirConCache(trimmed, cacheSubidas);
            return new GalleryMigrationResult(true, objectMapper.writeValueAsString(List.of(url)), yaSubida ? 0 : 1);
        }

        return new GalleryMigrationResult(false, raw, 0);
    }

    private String subirConCache(String dataUrl, Map<String, String> cacheSubidas) throws IOException {
        String key = dataUrl.trim();
        String existente = cacheSubidas.get(key);
        if (existente != null) {
            return existente;
        }
        String secureUrl = cloudinaryService.subirImagenDataUrl(key);
        cacheSubidas.put(key, secureUrl);
        return secureUrl;
    }

    private boolean esDataUrlImagen(String valor) {
        if (valor == null) {
            return false;
        }
        String trimmed = valor.trim();
        return trimmed.toLowerCase(Locale.ROOT).startsWith("data:image/");
    }

    private boolean esUrlCloudinary(String valor) {
        return valor != null && valor.trim().startsWith(CLOUDINARY_PREFIX);
    }

    private String normalizarTexto(String valor) {
        return valor == null ? "" : valor.trim();
    }

    private record ProductMigrationResult(boolean modificado, int principalMigrada, int adicionalesMigradas) {
    }

    private record GalleryMigrationResult(boolean modificado, String jsonActualizado, int cantidadMigrada) {
    }

    public record MigrationSummary(
            int totalProductosRevisados,
            int totalProductosActualizados,
            int totalImagenesMigradas,
            int totalErrores,
            List<String> errores) {
    }
}
