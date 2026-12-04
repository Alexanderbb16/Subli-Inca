package com.subliinca.backend;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@Entity
@Table(name = "productos")
public class Producto {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank(message = "El nombre del producto es obligatorio.")
    private String nombre;

    private String descripcion;

    @NotNull(message = "El precio del producto es obligatorio.")
    @DecimalMin(value = "0.0", message = "El precio debe ser mayor o igual a 0.")
    private Double precio;

    @Column(name = "precio_anterior")
    private Double precioAnterior;

    @Lob
    @Column(columnDefinition = "LONGTEXT")
    @JsonAlias("imagenUrl")
    private String imagen;

    @NotBlank(message = "La categoría del producto es obligatoria.")
    @Size(max = 60, message = "La categoría no puede superar los 60 caracteres.")
    private String categoria;

    private String subcategoria;

    @Lob
    @Column(columnDefinition = "LONGTEXT")
    private String galeriaJson;

    @Lob
    @Column(columnDefinition = "LONGTEXT")
    private String imagenesAdicionales;

    @Lob
    @Column(columnDefinition = "LONGTEXT")
    @JsonAlias("tallas")
    private String variantesJson;

    @Lob
    @Column(columnDefinition = "LONGTEXT")
    @JsonAlias("colores")
    private String coloresJson;

    @Column(name = "personalizable")
    private Boolean personalizable = Boolean.TRUE;

    @Column(name = "destacado")
    private Boolean destacado = Boolean.FALSE;

    private Boolean activo;

    public Producto() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getNombre() {
        return nombre;
    }

    public void setNombre(String nombre) {
        this.nombre = nombre;
    }

    public String getDescripcion() {
        return descripcion;
    }

    public void setDescripcion(String descripcion) {
        this.descripcion = descripcion;
    }

    public Double getPrecio() {
        return precio;
    }

    public void setPrecio(Double precio) {
        this.precio = precio;
    }

    public Double getPrecioAnterior() {
        return precioAnterior;
    }

    public void setPrecioAnterior(Double precioAnterior) {
        this.precioAnterior = precioAnterior;
    }

    public String getImagen() {
        return imagen;
    }

    public void setImagen(String imagen) {
        this.imagen = imagen;
    }

    public String getCategoria() {
        return categoria;
    }

    public void setCategoria(String categoria) {
        this.categoria = categoria;
    }

    public String getSubcategoria() {
        return subcategoria;
    }

    public void setSubcategoria(String subcategoria) {
        this.subcategoria = subcategoria;
    }

    public String getGaleriaJson() {
        return galeriaJson;
    }

    public void setGaleriaJson(String galeriaJson) {
        this.galeriaJson = galeriaJson;
    }

    public String getImagenesAdicionales() {
        return imagenesAdicionales != null ? imagenesAdicionales : galeriaJson;
    }

    public void setImagenesAdicionales(String imagenesAdicionales) {
        this.imagenesAdicionales = imagenesAdicionales;
    }

    public String getVariantesJson() {
        return variantesJson;
    }

    public void setVariantesJson(String variantesJson) {
        this.variantesJson = variantesJson;
    }

    public String getColoresJson() {
        return coloresJson;
    }

    public void setColoresJson(String coloresJson) {
        this.coloresJson = coloresJson;
    }

    public Boolean getPersonalizable() {
        return personalizable != null ? personalizable : Boolean.TRUE;
    }

    public void setPersonalizable(Boolean personalizable) {
        this.personalizable = personalizable != null ? personalizable : Boolean.TRUE;
    }

    public Boolean getDestacado() {
        return destacado != null ? destacado : Boolean.FALSE;
    }

    public void setDestacado(Boolean destacado) {
        this.destacado = destacado != null ? destacado : Boolean.FALSE;
    }

    public Boolean getActivo() {
        return activo;
    }

    public void setActivo(Boolean activo) {
        this.activo = activo;
    }
}
