package com.subliinca.backend;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/inventario")
public class InventarioController {

    private final InsumoRepository insumoRepository;

    public InventarioController(InsumoRepository insumoRepository) {
        this.insumoRepository = insumoRepository;
    }

    @GetMapping
    public List<Insumo> listarInsumos() {
        return insumoRepository.findAllByOrderByNombreAsc();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Insumo crearInsumo(@Valid @RequestBody Insumo insumo) {
        if (insumo.getId() == null || insumo.getId().isBlank()) {
            insumo.setId("custom-" + UUID.randomUUID().toString().substring(0, 8));
        }
        if (insumo.getPredeterminado() == null) {
            insumo.setPredeterminado(false);
        }
        return insumoRepository.save(insumo);
    }

    @PutMapping("/{id}")
    public Insumo guardarInsumo(@PathVariable String id, @Valid @RequestBody Insumo cambios) {
        Insumo insumo = insumoRepository.findById(id).orElseGet(() -> {
            Insumo nuevo = new Insumo();
            nuevo.setId(id);
            return nuevo;
        });
        insumo.setNombre(cambios.getNombre().trim());
        insumo.setStock(cambios.getStock());
        insumo.setMinimo(cambios.getMinimo());
        insumo.setPredeterminado(Boolean.TRUE.equals(cambios.getPredeterminado()));
        return insumoRepository.save(insumo);
    }

    @PutMapping("/sincronizar")
    @Transactional
    public List<Insumo> sincronizarInventario(@RequestBody List<Insumo> insumos) {
        if (insumos == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La lista de inventario es obligatoria.");
        }
        for (Insumo entrada : insumos) {
            if (entrada == null
                    || entrada.getNombre() == null || entrada.getNombre().isBlank()
                    || entrada.getStock() == null || entrada.getStock() < 0
                    || entrada.getMinimo() == null || entrada.getMinimo() < 0) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "Cada insumo debe incluir nombre, stock y mínimo válidos.");
            }
            String id = (entrada.getId() == null || entrada.getId().isBlank())
                    ? "custom-" + UUID.randomUUID().toString().substring(0, 8)
                    : entrada.getId().trim();
            Insumo insumo = insumoRepository.findById(id).orElseGet(() -> {
                Insumo nuevo = new Insumo();
                nuevo.setId(id);
                return nuevo;
            });
            insumo.setNombre(entrada.getNombre().trim());
            insumo.setStock(entrada.getStock());
            insumo.setMinimo(entrada.getMinimo());
            insumo.setPredeterminado(Boolean.TRUE.equals(entrada.getPredeterminado()));
            insumoRepository.save(insumo);
        }
        return insumoRepository.findAllByOrderByNombreAsc();
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void eliminarInsumo(@PathVariable String id) {
        if (!insumoRepository.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No se encontró el insumo solicitado.");
        }
        insumoRepository.deleteById(id);
    }
}
