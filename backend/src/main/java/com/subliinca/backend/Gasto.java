package com.subliinca.backend;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

@Entity
@Table(name = "gastos")
public class Gasto {

    @Id
    @Column(length = 100)
    private String id;

    @NotBlank(message = "El concepto del gasto es obligatorio.")
    @Column(nullable = false, length = 160)
    private String descripcion;

    @NotNull(message = "El monto del gasto es obligatorio.")
    @DecimalMin(value = "0.01", message = "El monto debe ser mayor que cero.")
    @Column(nullable = false)
    private Double monto;

    @Column(nullable = false)
    private Instant fecha;

    @Column(nullable = false)
    private Boolean datoPrueba = false;

    public Gasto() {
    }

    @PrePersist
    void inicializarValores() {
        if (fecha == null) {
            fecha = Instant.now();
        }
        if (datoPrueba == null) {
            datoPrueba = false;
        }
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getDescripcion() {
        return descripcion;
    }

    public void setDescripcion(String descripcion) {
        this.descripcion = descripcion;
    }

    public Double getMonto() {
        return monto;
    }

    public void setMonto(Double monto) {
        this.monto = monto;
    }

    public Instant getFecha() {
        return fecha;
    }

    public void setFecha(Instant fecha) {
        this.fecha = fecha;
    }

    public Boolean getDatoPrueba() {
        return datoPrueba;
    }

    public void setDatoPrueba(Boolean datoPrueba) {
        this.datoPrueba = datoPrueba;
    }
}
