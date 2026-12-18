package com.subliinca.backend;

import java.util.List;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/reclamaciones")
public class ReclamacionController {

    private final ReclamacionService reclamacionService;

    public ReclamacionController(ReclamacionService reclamacionService) {
        this.reclamacionService = reclamacionService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Reclamacion registrar(@Valid @RequestBody Reclamacion reclamacion) {
        return reclamacionService.registrar(reclamacion);
    }

    @GetMapping
    public List<Reclamacion> listar() {
        return reclamacionService.listarTodas();
    }

    @PutMapping("/{id}")
    public Reclamacion actualizarPut(@PathVariable Long id, @RequestBody ActualizacionReclamacionRequest body) {
        return reclamacionService.actualizarRespuesta(
                id,
                body != null ? body.estado() : null,
                body != null ? body.respuestaProveedor() : null);
    }

    @PatchMapping("/{id}")
    public Reclamacion actualizarPatch(@PathVariable Long id, @RequestBody ActualizacionReclamacionRequest body) {
        return reclamacionService.actualizarRespuesta(
                id,
                body != null ? body.estado() : null,
                body != null ? body.respuestaProveedor() : null);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void eliminar(@PathVariable Long id) {
        reclamacionService.eliminarPorId(id);
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void eliminarTodas() {
        reclamacionService.eliminarTodas();
    }

    public record ActualizacionReclamacionRequest(String estado, String respuestaProveedor) {
    }
}
