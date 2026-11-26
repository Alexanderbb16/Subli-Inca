package com.subliinca.backend;

import java.time.Instant;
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
@RequestMapping("/api/gastos")
public class GastoController {

    private final GastoRepository gastoRepository;

    public GastoController(GastoRepository gastoRepository) {
        this.gastoRepository = gastoRepository;
    }

    @GetMapping
    public List<Gasto> listarGastos() {
        return gastoRepository.findAllByOrderByFechaDesc();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Gasto registrarGasto(@Valid @RequestBody Gasto gasto) {
        prepararGasto(gasto);
        return gastoRepository.save(gasto);
    }

    @PutMapping("/{id}")
    public Gasto actualizarGasto(@PathVariable String id, @Valid @RequestBody Gasto cambios) {
        Gasto gasto = gastoRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "No se encontró el gasto solicitado."));
        gasto.setDescripcion(cambios.getDescripcion().trim());
        gasto.setMonto(cambios.getMonto());
        if (cambios.getFecha() != null) {
            gasto.setFecha(cambios.getFecha());
        }
        gasto.setDatoPrueba(Boolean.TRUE.equals(cambios.getDatoPrueba()));
        return gastoRepository.save(gasto);
    }

    @PostMapping("/lote")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public List<Gasto> registrarGastosLote(@RequestBody List<Gasto> gastos) {
        if (gastos == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La lista de gastos es obligatoria.");
        }
        for (Gasto gasto : gastos) {
            if (gasto == null
                    || gasto.getDescripcion() == null || gasto.getDescripcion().isBlank()
                    || gasto.getMonto() == null || gasto.getMonto() <= 0) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "Cada gasto debe incluir concepto y monto válidos.");
            }
            prepararGasto(gasto);
            gastoRepository.save(gasto);
        }
        return gastoRepository.findAllByOrderByFechaDesc();
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void eliminarGasto(@PathVariable String id) {
        if (!gastoRepository.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No se encontró el gasto solicitado.");
        }
        gastoRepository.deleteById(id);
    }

    private void prepararGasto(Gasto gasto) {
        if (gasto.getId() == null || gasto.getId().isBlank()) {
            gasto.setId("gas-" + UUID.randomUUID());
        }
        gasto.setDescripcion(gasto.getDescripcion().trim());
        if (gasto.getFecha() == null) {
            gasto.setFecha(Instant.now());
        }
        if (gasto.getDatoPrueba() == null) {
            gasto.setDatoPrueba(false);
        }
    }
}
