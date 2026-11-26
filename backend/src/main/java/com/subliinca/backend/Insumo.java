package com.subliinca.backend;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

@Entity
@Table(name = "inventario")
public class Insumo {

    @Id
    @Column(length = 100)
    private String id;

    @NotBlank(message = "El nombre del insumo es obligatorio.")
    @Column(nullable = false, length = 120)
    private String nombre;

    @NotNull(message = "El stock actual es obligatorio.")
    @DecimalMin(value = "0.0", message = "El stock no puede ser negativo.")
    @Column(nullable = false)
    private Double stock;

    @NotNull(message = "El stock mínimo es obligatorio.")
    @DecimalMin(value = "0.0", message = "El stock mínimo no puede ser negativo.")
    @Column(nullable = false)
    private Double minimo;

    @Column(nullable = false)
    private Boolean predeterminado = false;

    private Instant fechaActualizacion;

    public Insumo() {
    }

    @PrePersist
    @PreUpdate
    void actualizarMarcaTiempo() {
        fechaActualizacion = Instant.now();
        if (predeterminado == null) {
            predeterminado = false;
        }
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getNombre() {
        return nombre;
    }

    public void setNombre(String nombre) {
        this.nombre = nombre;
    }

    public Double getStock() {
        return stock;
    }

    public void setStock(Double stock) {
        this.stock = stock;
    }

    public Double getMinimo() {
        return minimo;
    }

    public void setMinimo(Double minimo) {
        this.minimo = minimo;
    }

    public Boolean getPredeterminado() {
        return predeterminado;
    }

    public void setPredeterminado(Boolean predeterminado) {
        this.predeterminado = predeterminado;
    }

    public Instant getFechaActualizacion() {
        return fechaActualizacion;
    }

    public void setFechaActualizacion(Instant fechaActualizacion) {
        this.fechaActualizacion = fechaActualizacion;
    }
}
