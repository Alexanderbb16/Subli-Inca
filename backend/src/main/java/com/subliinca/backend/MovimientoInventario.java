package com.subliinca.backend;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotBlank;

@Entity
@Table(name = "movimientos_inventario")
public class MovimientoInventario {

    @Id
    @Column(length = 100)
    private String id;

    @Column(length = 100)
    private String pedidoId;

    @Column(length = 100)
    private String pedidoCodigo;

    @NotBlank(message = "El tipo de movimiento es obligatorio.")
    @Column(nullable = false, length = 80)
    private String tipo;

    @NotBlank(message = "El detalle de líneas del movimiento es obligatorio.")
    @Lob
    @Column(columnDefinition = "LONGTEXT", nullable = false)
    private String lineasJson;

    @Column(nullable = false)
    private Instant fechaCreacion;

    public MovimientoInventario() {
    }

    @PrePersist
    void inicializarFecha() {
        if (fechaCreacion == null) {
            fechaCreacion = Instant.now();
        }
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getPedidoId() {
        return pedidoId;
    }

    public void setPedidoId(String pedidoId) {
        this.pedidoId = pedidoId;
    }

    public String getPedidoCodigo() {
        return pedidoCodigo;
    }

    public void setPedidoCodigo(String pedidoCodigo) {
        this.pedidoCodigo = pedidoCodigo;
    }

    public String getTipo() {
        return tipo;
    }

    public void setTipo(String tipo) {
        this.tipo = tipo;
    }

    public String getLineasJson() {
        return lineasJson;
    }

    public void setLineasJson(String lineasJson) {
        this.lineasJson = lineasJson;
    }

    public Instant getFechaCreacion() {
        return fechaCreacion;
    }

    public void setFechaCreacion(Instant fechaCreacion) {
        this.fechaCreacion = fechaCreacion;
    }
}
