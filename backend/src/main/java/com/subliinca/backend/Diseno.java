package com.subliinca.backend;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotBlank;

@Entity
@Table(name = "disenos")
public class Diseno {

    @Id
    @Column(length = 100)
    private String id;

    @NotBlank(message = "El nombre del diseño es obligatorio.")
    @Column(nullable = false, length = 120)
    private String nombre;

    @Column(nullable = false, length = 60)
    private String categoria = "General";

    @Column(nullable = false, length = 40)
    private String estado = "En revisión";

    @Column(name = "producto_id", length = 60)
    private String productoId = "";

    @Column(name = "producto_nombre", length = 160)
    private String productoNombre = "";

    @Column(name = "imagen_url", length = 1000)
    private String imagenUrl = "";

    @Column(name = "enlace_externo", length = 1000)
    private String enlaceExterno = "";

    @Column(length = 500)
    private String notas = "";

    @Column(name = "fecha_creacion", nullable = false)
    private Instant fechaCreacion;

    @Column(name = "fecha_actualizacion", nullable = false)
    private Instant fechaActualizacion;

    public Diseno() {
    }

    @PrePersist
    void inicializarValores() {
        Instant ahora = Instant.now();
        if (fechaCreacion == null) {
            fechaCreacion = ahora;
        }
        if (fechaActualizacion == null) {
            fechaActualizacion = ahora;
        }
        if (categoria == null || categoria.isBlank()) {
            categoria = "General";
        }
        if (estado == null || estado.isBlank()) {
            estado = "En revisión";
        }
        if (productoId == null) {
            productoId = "";
        }
        if (productoNombre == null) {
            productoNombre = "";
        }
        if (imagenUrl == null) {
            imagenUrl = "";
        }
        if (enlaceExterno == null) {
            enlaceExterno = "";
        }
        if (notas == null) {
            notas = "";
        }
    }

    @PreUpdate
    void actualizarTimestamp() {
        fechaActualizacion = Instant.now();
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

    public String getCategoria() {
        return categoria;
    }

    public void setCategoria(String categoria) {
        this.categoria = categoria;
    }

    public String getEstado() {
        return estado;
    }

    public void setEstado(String estado) {
        this.estado = estado;
    }

    public String getProductoId() {
        return productoId;
    }

    public void setProductoId(String productoId) {
        this.productoId = productoId;
    }

    public String getProductoNombre() {
        return productoNombre;
    }

    public void setProductoNombre(String productoNombre) {
        this.productoNombre = productoNombre;
    }

    public String getImagenUrl() {
        return imagenUrl;
    }

    public void setImagenUrl(String imagenUrl) {
        this.imagenUrl = imagenUrl;
    }

    public String getEnlaceExterno() {
        return enlaceExterno;
    }

    public void setEnlaceExterno(String enlaceExterno) {
        this.enlaceExterno = enlaceExterno;
    }

    public String getNotas() {
        return notas;
    }

    public void setNotas(String notas) {
        this.notas = notas;
    }

    public Instant getFechaCreacion() {
        return fechaCreacion;
    }

    public void setFechaCreacion(Instant fechaCreacion) {
        this.fechaCreacion = fechaCreacion;
    }

    public Instant getFechaActualizacion() {
        return fechaActualizacion;
    }

    public void setFechaActualizacion(Instant fechaActualizacion) {
        this.fechaActualizacion = fechaActualizacion;
    }
}
