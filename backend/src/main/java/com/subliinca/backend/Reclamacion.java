package com.subliinca.backend;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@Entity
@Table(name = "reclamaciones")
public class Reclamacion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 30)
    private String codigo;

    @Column(name = "fecha_registro", nullable = false)
    private LocalDateTime fechaRegistro;

    @NotBlank(message = "El nombre completo es obligatorio.")
    @Size(max = 160, message = "El nombre completo no puede superar los 160 caracteres.")
    @Column(name = "nombre_completo", nullable = false, length = 160)
    private String nombreCompleto;

    @Size(max = 160, message = "El nombre del padre, madre o apoderado no puede superar los 160 caracteres.")
    @Column(name = "apoderado", length = 160)
    private String apoderado;

    @NotBlank(message = "El tipo de documento es obligatorio.")
    @Size(max = 20, message = "El tipo de documento no es válido.")
    @Column(name = "tipo_documento", nullable = false, length = 20)
    private String tipoDocumento;

    @NotBlank(message = "El número de documento es obligatorio.")
    @Size(max = 30, message = "El número de documento no puede superar los 30 caracteres.")
    @Column(name = "numero_documento", nullable = false, length = 30)
    private String numeroDocumento;

    @NotBlank(message = "El teléfono es obligatorio.")
    @Size(max = 30, message = "El teléfono no puede superar los 30 caracteres.")
    @Column(nullable = false, length = 30)
    private String telefono;

    @NotBlank(message = "El correo electrónico es obligatorio.")
    @Email(message = "Ingresa un correo electrónico válido.")
    @Size(max = 160, message = "El correo no puede superar los 160 caracteres.")
    @Column(nullable = false, length = 160)
    private String correo;

    @NotBlank(message = "La dirección es obligatoria.")
    @Size(max = 250, message = "La dirección no puede superar los 250 caracteres.")
    @Column(nullable = false, length = 250)
    private String direccion;

    @NotBlank(message = "El tipo de bien es obligatorio.")
    @Size(max = 20, message = "El tipo de bien no es válido.")
    @Column(name = "tipo_bien", nullable = false, length = 20)
    private String tipoBien;

    @DecimalMin(value = "0.0", message = "El monto reclamado debe ser mayor o igual a 0.")
    @Column(name = "monto_reclamado", precision = 10, scale = 2)
    private BigDecimal montoReclamado;

    @NotBlank(message = "La descripción del bien o servicio es obligatoria.")
    @Size(max = 300, message = "La descripción del bien no puede superar los 300 caracteres.")
    @Column(name = "descripcion_bien", nullable = false, length = 300)
    private String descripcionBien;

    @NotBlank(message = "El tipo de registro (Reclamo o Queja) es obligatorio.")
    @Size(max = 20, message = "El tipo de registro no es válido.")
    @Column(name = "tipo_registro", nullable = false, length = 20)
    private String tipoRegistro;

    @NotBlank(message = "El detalle del reclamo o queja es obligatorio.")
    @Column(nullable = false, columnDefinition = "TEXT")
    private String detalle;

    @NotBlank(message = "El pedido del consumidor es obligatorio.")
    @Column(name = "pedido_consumidor", nullable = false, columnDefinition = "TEXT")
    private String pedidoConsumidor;

    @Column(nullable = false, length = 20)
    private String estado = "PENDIENTE";

    @Column(name = "respuesta_proveedor", columnDefinition = "TEXT")
    private String respuestaProveedor;

    @Column(name = "fecha_respuesta")
    private LocalDateTime fechaRespuesta;

    public Reclamacion() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getCodigo() {
        return codigo;
    }

    public void setCodigo(String codigo) {
        this.codigo = codigo;
    }

    public LocalDateTime getFechaRegistro() {
        return fechaRegistro;
    }

    public void setFechaRegistro(LocalDateTime fechaRegistro) {
        this.fechaRegistro = fechaRegistro;
    }

    public String getNombreCompleto() {
        return nombreCompleto;
    }

    public void setNombreCompleto(String nombreCompleto) {
        this.nombreCompleto = nombreCompleto;
    }

    public String getApoderado() {
        return apoderado;
    }

    public void setApoderado(String apoderado) {
        this.apoderado = apoderado;
    }

    public String getTipoDocumento() {
        return tipoDocumento;
    }

    public void setTipoDocumento(String tipoDocumento) {
        this.tipoDocumento = tipoDocumento;
    }

    public String getNumeroDocumento() {
        return numeroDocumento;
    }

    public void setNumeroDocumento(String numeroDocumento) {
        this.numeroDocumento = numeroDocumento;
    }

    public String getTelefono() {
        return telefono;
    }

    public void setTelefono(String telefono) {
        this.telefono = telefono;
    }

    public String getCorreo() {
        return correo;
    }

    public void setCorreo(String correo) {
        this.correo = correo;
    }

    public String getDireccion() {
        return direccion;
    }

    public void setDireccion(String direccion) {
        this.direccion = direccion;
    }

    public String getTipoBien() {
        return tipoBien;
    }

    public void setTipoBien(String tipoBien) {
        this.tipoBien = tipoBien;
    }

    public BigDecimal getMontoReclamado() {
        return montoReclamado;
    }

    public void setMontoReclamado(BigDecimal montoReclamado) {
        this.montoReclamado = montoReclamado;
    }

    public String getDescripcionBien() {
        return descripcionBien;
    }

    public void setDescripcionBien(String descripcionBien) {
        this.descripcionBien = descripcionBien;
    }

    public String getTipoRegistro() {
        return tipoRegistro;
    }

    public void setTipoRegistro(String tipoRegistro) {
        this.tipoRegistro = tipoRegistro;
    }

    public String getDetalle() {
        return detalle;
    }

    public void setDetalle(String detalle) {
        this.detalle = detalle;
    }

    public String getPedidoConsumidor() {
        return pedidoConsumidor;
    }

    public void setPedidoConsumidor(String pedidoConsumidor) {
        this.pedidoConsumidor = pedidoConsumidor;
    }

    public String getEstado() {
        return estado;
    }

    public void setEstado(String estado) {
        this.estado = estado;
    }

    public String getRespuestaProveedor() {
        return respuestaProveedor;
    }

    public void setRespuestaProveedor(String respuestaProveedor) {
        this.respuestaProveedor = respuestaProveedor;
    }

    public LocalDateTime getFechaRespuesta() {
        return fechaRespuesta;
    }

    public void setFechaRespuesta(LocalDateTime fechaRespuesta) {
        this.fechaRespuesta = fechaRespuesta;
    }
}
