package com.subliinca.backend;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(
        controllers = PedidoController.class,
        properties = {
                "SUBLI_ADMIN_USERNAME=test-admin",
                "SUBLI_ADMIN_PASSWORD=test-only-password-12345",
                "SUBLI_CORS_ALLOWED_ORIGINS=http://localhost:5500"
        })
@Import(SecurityConfig.class)
class PedidoControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private PedidoRepository pedidoRepository;

    @MockitoBean
    private MovimientoInventarioRepository movimientoInventarioRepository;

    @MockitoBean
    private ProductoRepository productoRepository;

    @Test
    void deletePedidoRequiresAdminAuthentication() throws Exception {
        mockMvc.perform(delete("/api/pedidos/16").with(csrf()))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void deletePedidoRemovesOrderAndAssociatedMovements() throws Exception {
        Pedido pedido = new Pedido();
        pedido.setId(16L);
        pedido.setCodigo("PED-1016");
        pedido.setClienteNombre("Cliente Prueba");

        when(pedidoRepository.findById(16L)).thenReturn(Optional.of(pedido));

        mockMvc.perform(delete("/api/pedidos/16")
                        .with(user("test-admin").roles("ADMIN"))
                        .with(csrf()))
                .andExpect(status().isNoContent());

        verify(movimientoInventarioRepository).deleteByPedidoId("16");
        verify(movimientoInventarioRepository).deleteByPedidoCodigo("PED-1016");
        verify(pedidoRepository).delete(pedido);
    }

    @Test
    void deleteMissingPedidoReturnsNotFound() throws Exception {
        when(pedidoRepository.findById(999L)).thenReturn(Optional.empty());

        mockMvc.perform(delete("/api/pedidos/999")
                        .with(user("test-admin").roles("ADMIN"))
                        .with(csrf()))
                .andExpect(status().isNotFound());
    }
}
