package com.subliinca.backend;

import java.util.List;
import java.util.UUID;

import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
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
import org.springframework.transaction.annotation.Transactional;

@RestController
@RequestMapping("/api/pedidos")
public class PedidoController {

    private final PedidoRepository pedidoRepository;

    public PedidoController(PedidoRepository pedidoRepository) {
        this.pedidoRepository = pedidoRepository;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Pedido crearPedido(@RequestBody Pedido pedido) {
        pedido.setId(null);
        pedido.setFechaCreacion(null);
        if (pedido.getCodigo() == null || pedido.getCodigo().isBlank()) {
            pedido.setCodigo("TMP-" + UUID.randomUUID());
        }
        Pedido guardado = pedidoRepository.save(pedido);
        if (pedido.getCodigo().startsWith("TMP-")) {
            String codigo = "PED-" + (guardado.getId() + 1000);
            if (pedidoRepository.existsByCodigo(codigo)) {
                codigo += "-" + UUID.randomUUID().toString().substring(0, 4).toUpperCase();
            }
            guardado.setCodigo(codigo);
        }
        return pedidoRepository.save(guardado);
    }

    @GetMapping
    public List<Pedido> listarPedidos() {
        return pedidoRepository.findAll(Sort.by(Sort.Direction.DESC, "fechaCreacion"));
    }

    @PutMapping("/{id}")
    public Pedido actualizarPedido(@PathVariable Long id, @RequestBody Pedido cambios) {
        Pedido pedido = buscarPedido(id);
        pedido.setCodigo(cambios.getCodigo() == null ? pedido.getCodigo() : cambios.getCodigo());
        pedido.setClienteNombre(cambios.getClienteNombre());
        pedido.setClienteTelefono(cambios.getClienteTelefono());
        pedido.setItemsJson(cambios.getItemsJson());
        pedido.setImagenReferencia(cambios.getImagenReferencia());
        pedido.setTotal(cambios.getTotal());
        pedido.setCostoProduccion(cambios.getCostoProduccion());
        pedido.setAdelanto(cambios.getAdelanto());
        pedido.setEstado(cambios.getEstado());
        pedido.setStockDescontado(cambios.getStockDescontado());
        return pedidoRepository.save(pedido);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void eliminarPedido(@PathVariable Long id) {
        pedidoRepository.delete(buscarPedido(id));
    }

    private Pedido buscarPedido(Long id) {
        return pedidoRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "No se encontró el pedido solicitado."));
    }
}
