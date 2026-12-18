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
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/movimientos")
public class MovimientoInventarioController {

    private final MovimientoInventarioRepository movimientoRepository;

    public MovimientoInventarioController(MovimientoInventarioRepository movimientoRepository) {
        this.movimientoRepository = movimientoRepository;
    }

    @GetMapping
    public List<MovimientoInventario> listarMovimientos() {
        return movimientoRepository.findAllByOrderByFechaCreacionDesc();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public MovimientoInventario registrarMovimiento(@Valid @RequestBody MovimientoInventario movimiento) {
        prepararMovimiento(movimiento);
        return movimientoRepository.save(movimiento);
    }

    @PostMapping("/lote")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public List<MovimientoInventario> registrarMovimientosLote(@RequestBody List<MovimientoInventario> movimientos) {
        if (movimientos == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La lista de movimientos es obligatoria.");
        }
        for (MovimientoInventario movimiento : movimientos) {
            if (movimiento == null
                    || movimiento.getTipo() == null || movimiento.getTipo().isBlank()
                    || movimiento.getLineasJson() == null || movimiento.getLineasJson().isBlank()) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "Cada movimiento debe incluir tipo y líneas válidas.");
            }
            prepararMovimiento(movimiento);
            movimientoRepository.save(movimiento);
        }
        return movimientoRepository.findAllByOrderByFechaCreacionDesc();
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void eliminarMovimiento(@PathVariable String id) {
        if (!movimientoRepository.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No se encontró el movimiento solicitado.");
        }
        movimientoRepository.deleteById(id);
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void eliminarTodosLosMovimientos() {
        movimientoRepository.deleteAllInBatch();
    }

    private void prepararMovimiento(MovimientoInventario movimiento) {
        if (movimiento.getId() == null || movimiento.getId().isBlank()) {
            movimiento.setId("mov-" + UUID.randomUUID());
        }
        if (movimiento.getFechaCreacion() == null) {
            movimiento.setFechaCreacion(Instant.now());
        }
    }
}
