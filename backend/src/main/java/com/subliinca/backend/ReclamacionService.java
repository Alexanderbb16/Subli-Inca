package com.subliinca.backend;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ReclamacionService {

    private static final ZoneId ZONA_PERU = ZoneId.of("America/Lima");

    private final ReclamacionRepository reclamacionRepository;

    public ReclamacionService(ReclamacionRepository reclamacionRepository) {
        this.reclamacionRepository = reclamacionRepository;
    }

    public List<Reclamacion> listarTodas() {
        return reclamacionRepository.findAllByOrderByFechaRegistroDesc();
    }

    @Transactional
    public synchronized Reclamacion registrar(Reclamacion entrada) {
        if (entrada == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Los datos de la reclamación son obligatorios.");
        }

        String tipoDocumento = normalizarEnum(entrada.getTipoDocumento(), List.of("DNI", "CE"), "El tipo de documento debe ser DNI o CE.");
        String tipoBien = normalizarEnum(entrada.getTipoBien(), List.of("PRODUCTO", "SERVICIO"), "El tipo de bien debe ser PRODUCTO o SERVICIO.");
        String tipoRegistro = normalizarEnum(entrada.getTipoRegistro(), List.of("RECLAMO", "QUEJA"), "El tipo de registro debe ser RECLAMO o QUEJA.");

        if (entrada.getMontoReclamado() != null && entrada.getMontoReclamado().compareTo(BigDecimal.ZERO) < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El monto reclamado no puede ser negativo.");
        }

        LocalDateTime ahora = LocalDateTime.now(ZONA_PERU);
        String codigo = generarCodigoCorrelativo(ahora.getYear());

        Reclamacion nueva = new Reclamacion();
        nueva.setCodigo(codigo);
        nueva.setFechaRegistro(ahora);
        nueva.setNombreCompleto(entrada.getNombreCompleto().trim());
        String apoderado = entrada.getApoderado() == null ? "" : entrada.getApoderado().trim();
        nueva.setApoderado(apoderado.isEmpty() ? null : apoderado);
        nueva.setTipoDocumento(tipoDocumento);
        nueva.setNumeroDocumento(entrada.getNumeroDocumento().trim());
        nueva.setTelefono(entrada.getTelefono().trim());
        nueva.setCorreo(entrada.getCorreo().trim());
        nueva.setDireccion(entrada.getDireccion().trim());
        nueva.setTipoBien(tipoBien);
        nueva.setMontoReclamado(entrada.getMontoReclamado());
        nueva.setDescripcionBien(entrada.getDescripcionBien().trim());
        nueva.setTipoRegistro(tipoRegistro);
        nueva.setDetalle(entrada.getDetalle().trim());
        nueva.setPedidoConsumidor(entrada.getPedidoConsumidor().trim());
        nueva.setEstado("PENDIENTE");
        nueva.setRespuestaProveedor(null);
        nueva.setFechaRespuesta(null);

        return reclamacionRepository.save(nueva);
    }

    @Transactional
    public Reclamacion actualizarRespuesta(Long id, String estadoRaw, String respuestaRaw) {
        Reclamacion existente = reclamacionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "No se encontró la hoja de reclamación solicitada."));

        String respuesta = respuestaRaw == null ? "" : respuestaRaw.trim();
        String estadoNormalizado;
        if (estadoRaw == null || estadoRaw.isBlank()) {
            estadoNormalizado = respuesta.isEmpty() ? existente.getEstado() : "ATENDIDO";
        } else {
            estadoNormalizado = normalizarEnum(estadoRaw, List.of("PENDIENTE", "ATENDIDO"),
                    "El estado debe ser PENDIENTE o ATENDIDO.");
        }

        existente.setEstado(estadoNormalizado);
        existente.setRespuestaProveedor(respuesta.isEmpty() ? null : respuesta);
        if ("ATENDIDO".equals(estadoNormalizado) || !respuesta.isEmpty()) {
            existente.setFechaRespuesta(LocalDateTime.now(ZONA_PERU));
        } else {
            existente.setFechaRespuesta(null);
        }

        return reclamacionRepository.save(existente);
    }

    @Transactional
    public void eliminarPorId(Long id) {
        if (!reclamacionRepository.existsById(id)) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "No se encontró la hoja de reclamación solicitada.");
        }
        reclamacionRepository.deleteById(id);
    }

    @Transactional
    public void eliminarTodas() {
        reclamacionRepository.deleteAllInBatch();
    }

    private String generarCodigoCorrelativo(int anio) {
        String prefijo = "HR-" + anio + "-";
        int siguiente = reclamacionRepository
                .findTopByCodigoStartingWithOrderByCodigoDesc(prefijo)
                .map(Reclamacion::getCodigo)
                .map(cod -> {
                    try {
                        return Integer.parseInt(cod.substring(prefijo.length())) + 1;
                    } catch (NumberFormatException | IndexOutOfBoundsException ex) {
                        return 1;
                    }
                })
                .orElse(1);
        return String.format(Locale.ROOT, "%s%04d", prefijo, siguiente);
    }

    private String normalizarEnum(String valor, List<String> permitidos, String mensajeError) {
        if (valor == null || valor.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, mensajeError);
        }
        String norm = valor.trim().toUpperCase(Locale.ROOT);
        if (!permitidos.contains(norm)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, mensajeError);
        }
        return norm;
    }
}
