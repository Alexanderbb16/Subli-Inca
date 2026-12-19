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
    private final MovimientoInventarioRepository movimientoInventarioRepository;

    public PedidoController(
            PedidoRepository pedidoRepository,
            MovimientoInventarioRepository movimientoInventarioRepository) {
        this.pedidoRepository = pedidoRepository;
        this.movimientoInventarioRepository = movimientoInventarioRepository;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Pedido crearPedido(@RequestBody Pedido pedido) {
        validarYNormalizarPedido(pedido);
        pedido.setId(null);
        pedido.setFechaCreacion(null);
        if (pedido.getCodigo() == null || pedido.getCodigo().isBlank()) {
            pedido.setCodigo("TMP-" + UUID.randomUUID());
        } else {
            pedido.setCodigo(pedido.getCodigo().trim());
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

    private void validarYNormalizarPedido(Pedido pedido) {
        if (pedido == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El cuerpo del pedido es obligatorio.");
        }
        String nombre = pedido.getClienteNombre() == null ? "" : pedido.getClienteNombre().trim();
        if (nombre.length() < 2 || nombre.length() > 120) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El nombre del cliente debe tener entre 2 y 120 caracteres.");
        }
        pedido.setClienteNombre(nombre);

        if (pedido.getClienteTelefono() != null) {
            String telefono = pedido.getClienteTelefono().trim();
            if (telefono.length() > 25) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El teléfono excede la longitud máxima permitida.");
            }
            pedido.setClienteTelefono(telefono);
        }

        if (pedido.getCodigo() != null && pedido.getCodigo().trim().length() > 60) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El código de pedido es demasiado largo.");
        }

        if (pedido.getTotal() == null || !Double.isFinite(pedido.getTotal())
                || pedido.getTotal() < 0 || pedido.getTotal() > 1_000_000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El total del pedido no es válido.");
        }

        if (pedido.getCostoProduccion() != null
                && (!Double.isFinite(pedido.getCostoProduccion()) || pedido.getCostoProduccion() < 0)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El costo de producción no es válido.");
        }

        if (pedido.getAdelanto() != null
                && (!Double.isFinite(pedido.getAdelanto()) || pedido.getAdelanto() < 0)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El adelanto no es válido.");
        }

        if (pedido.getItemsJson() != null && pedido.getItemsJson().length() > 200_000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El detalle del pedido excede el tamaño permitido.");
        }

        if (pedido.getImagenReferencia() != null && !pedido.getImagenReferencia().isBlank()) {
            String ref = pedido.getImagenReferencia().trim();
            if (ref.length() > 5_000_000) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La imagen de referencia es demasiado grande.");
            }
            String refLower = ref.toLowerCase();
            if (refLower.startsWith("javascript:") || refLower.startsWith("vbscript:")
                    || refLower.startsWith("data:text/html") || refLower.startsWith("data:image/svg")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La URL de imagen de referencia no está permitida.");
            }
            pedido.setImagenReferencia(ref);
        }

        String estado = pedido.getEstado() == null ? "" : pedido.getEstado().trim();
        if (estado.isEmpty()) {
            pedido.setEstado("Pendiente");
        } else if (estado.length() > 40) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El estado del pedido no es válido.");
        } else {
            pedido.setEstado(estado);
        }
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
    @Transactional
    public void eliminarPedido(@PathVariable Long id) {
        Pedido pedido = buscarPedido(id);
        movimientoInventarioRepository.deleteByPedidoId(String.valueOf(id));
        if (pedido.getCodigo() != null && !pedido.getCodigo().isBlank()) {
            movimientoInventarioRepository.deleteByPedidoCodigo(pedido.getCodigo().trim());
        }
        pedidoRepository.delete(pedido);
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void eliminarTodosLosPedidos() {
        pedidoRepository.deleteAllInBatch();
    }

    private Pedido buscarPedido(Long id) {
        return pedidoRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "No se encontró el pedido solicitado."));
    }
}
