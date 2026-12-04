package com.subliinca.backend;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(
        controllers = {
                InventarioController.class,
                MovimientoInventarioController.class,
                GastoController.class
        },
        properties = {
                "SUBLI_ADMIN_USERNAME=test-admin",
                "SUBLI_ADMIN_PASSWORD=test-only-password-12345",
                "SUBLI_CORS_ALLOWED_ORIGINS=http://localhost:5500"
        })
@Import(SecurityConfig.class)
class ErpControllersTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private InsumoRepository insumoRepository;

    @MockitoBean
    private MovimientoInventarioRepository movimientoRepository;

    @MockitoBean
    private GastoRepository gastoRepository;

    @MockitoBean
    private ProductoRepository productoRepository;

    @Test
    void erpRoutesRequireAdminAuthentication() throws Exception {
        mockMvc.perform(get("/api/inventario")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/movimientos")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/gastos")).andExpect(status().isUnauthorized());
    }

    @Test
    void inventarioCrudAndSyncWorkForAdmin() throws Exception {
        Insumo polo = new Insumo();
        polo.setId("polo-blanco");
        polo.setNombre("Polo Blanco Sublimable");
        polo.setStock(15.0);
        polo.setMinimo(5.0);
        polo.setPredeterminado(true);

        when(insumoRepository.findAllByOrderByNombreAsc()).thenReturn(List.of(polo));
        when(insumoRepository.findById("polo-blanco")).thenReturn(Optional.of(polo));
        when(insumoRepository.save(any(Insumo.class))).thenAnswer(inv -> inv.getArgument(0));
        when(insumoRepository.existsById("polo-blanco")).thenReturn(true);

        mockMvc.perform(get("/api/inventario").with(user("test-admin").roles("ADMIN")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value("polo-blanco"))
                .andExpect(jsonPath("$[0].stock").value(15.0));

        mockMvc.perform(put("/api/inventario/sincronizar")
                        .with(user("test-admin").roles("ADMIN"))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                [{"id":"polo-blanco","nombre":"Polo Blanco Sublimable","stock":12,"minimo":5,"predeterminado":true}]
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value("polo-blanco"));

        mockMvc.perform(delete("/api/inventario/polo-blanco")
                        .with(user("test-admin").roles("ADMIN"))
                        .with(csrf()))
                .andExpect(status().isNoContent());
        verify(insumoRepository).deleteById("polo-blanco");
    }

    @Test
    void movimientosPostAndListWorkForAdmin() throws Exception {
        MovimientoInventario mov = new MovimientoInventario();
        mov.setId("mov-1");
        mov.setPedidoId("10");
        mov.setPedidoCodigo("PED-1010");
        mov.setTipo("descuento");
        mov.setLineasJson("[{\"inventoryItemId\":\"polo-blanco\",\"quantity\":2}]");
        mov.setFechaCreacion(Instant.parse("2026-11-24T20:00:00Z"));

        when(movimientoRepository.save(any(MovimientoInventario.class))).thenAnswer(inv -> inv.getArgument(0));
        when(movimientoRepository.findAllByOrderByFechaCreacionDesc()).thenReturn(List.of(mov));

        mockMvc.perform(post("/api/movimientos")
                        .with(user("test-admin").roles("ADMIN"))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"id":"mov-1","pedidoId":"10","pedidoCodigo":"PED-1010","tipo":"descuento","lineasJson":"[{\\"inventoryItemId\\":\\"polo-blanco\\",\\"quantity\\":2}]","fechaCreacion":"2026-11-24T20:00:00Z"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value("mov-1"))
                .andExpect(jsonPath("$.tipo").value("descuento"));

        mockMvc.perform(get("/api/movimientos").with(user("test-admin").roles("ADMIN")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].pedidoCodigo").value("PED-1010"));
    }

    @Test
    void gastosCreateUpdateAndDeleteWorkForAdmin() throws Exception {
        Gasto gasto = new Gasto();
        gasto.setId("gas-1");
        gasto.setDescripcion("Tinta sublimación");
        gasto.setMonto(85.5);
        gasto.setFecha(Instant.parse("2026-11-24T17:00:00Z"));
        gasto.setDatoPrueba(false);

        when(gastoRepository.save(any(Gasto.class))).thenAnswer(inv -> inv.getArgument(0));
        when(gastoRepository.findAllByOrderByFechaDesc()).thenReturn(List.of(gasto));
        when(gastoRepository.existsById(anyString())).thenReturn(true);

        mockMvc.perform(post("/api/gastos")
                        .with(user("test-admin").roles("ADMIN"))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"id":"gas-1","descripcion":"Tinta sublimación","monto":85.5,"fecha":"2026-11-24T17:00:00Z","datoPrueba":false}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.descripcion").value("Tinta sublimación"))
                .andExpect(jsonPath("$.monto").value(85.5));

        mockMvc.perform(get("/api/gastos").with(user("test-admin").roles("ADMIN")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value("gas-1"));

        mockMvc.perform(delete("/api/gastos/gas-1")
                        .with(user("test-admin").roles("ADMIN"))
                        .with(csrf()))
                .andExpect(status().isNoContent());
        verify(gastoRepository).deleteById("gas-1");
    }
}
