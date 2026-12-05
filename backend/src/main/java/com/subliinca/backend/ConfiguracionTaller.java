package com.subliinca.backend;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

@Entity
@Table(name = "configuracion_taller")
public class ConfiguracionTaller {

    public static final Long SINGLETON_ID = 1L;
    public static final String DEFAULT_ADVISOR_1_NAME = "Vanessa";
    public static final String DEFAULT_ADVISOR_1_PHONE = "51912689377";
    public static final String DEFAULT_ADVISOR_2_NAME = "Joaquín";
    public static final String DEFAULT_ADVISOR_2_PHONE = "51978323792";

    @Id
    private Long id = SINGLETON_ID;

    @Column(nullable = false, length = 120)
    private String businessName = "SUBLI-INCA";

    @Column(length = 60)
    private String legalId = "";

    @Column(length = 200)
    private String businessAddress = "";

    @Column(length = 120)
    private String deliveryEstimate = "";

    @Column(length = 400)
    private String receiptMessage = "Gracias por confiar en SUBLI-INCA.";

    @Column(nullable = false, length = 60)
    private String advisor1Name = DEFAULT_ADVISOR_1_NAME;

    @Column(nullable = false, length = 25)
    private String advisor1Phone = DEFAULT_ADVISOR_1_PHONE;

    @Column(nullable = false)
    private Boolean advisor1Active = true;

    @Column(nullable = false, length = 60)
    private String advisor2Name = DEFAULT_ADVISOR_2_NAME;

    @Column(nullable = false, length = 25)
    private String advisor2Phone = DEFAULT_ADVISOR_2_PHONE;

    @Column(nullable = false)
    private Boolean advisor2Active = true;

    @Column(nullable = false)
    private Instant updatedAt = Instant.now();

    public ConfiguracionTaller() {
    }

    public static ConfiguracionTaller porDefecto() {
        ConfiguracionTaller config = new ConfiguracionTaller();
        config.setId(SINGLETON_ID);
        config.setBusinessName("SUBLI-INCA");
        config.setLegalId("");
        config.setBusinessAddress("");
        config.setDeliveryEstimate("");
        config.setReceiptMessage("Gracias por confiar en SUBLI-INCA.");
        config.setAdvisor1Name(DEFAULT_ADVISOR_1_NAME);
        config.setAdvisor1Phone(DEFAULT_ADVISOR_1_PHONE);
        config.setAdvisor1Active(true);
        config.setAdvisor2Name(DEFAULT_ADVISOR_2_NAME);
        config.setAdvisor2Phone(DEFAULT_ADVISOR_2_PHONE);
        config.setAdvisor2Active(true);
        config.setUpdatedAt(Instant.now());
        return config;
    }

    @PrePersist
    @PreUpdate
    void normalizarAntesDeGuardar() {
        if (id == null) {
            id = SINGLETON_ID;
        }
        if (businessName == null || businessName.isBlank()) {
            businessName = "SUBLI-INCA";
        }
        if (advisor1Name == null || advisor1Name.isBlank()) {
            advisor1Name = DEFAULT_ADVISOR_1_NAME;
        }
        if (advisor1Phone == null || advisor1Phone.isBlank()) {
            advisor1Phone = DEFAULT_ADVISOR_1_PHONE;
        }
        if (advisor1Active == null) {
            advisor1Active = true;
        }
        if (advisor2Name == null || advisor2Name.isBlank()) {
            advisor2Name = DEFAULT_ADVISOR_2_NAME;
        }
        if (advisor2Phone == null || advisor2Phone.isBlank()) {
            advisor2Phone = DEFAULT_ADVISOR_2_PHONE;
        }
        if (advisor2Active == null) {
            advisor2Active = true;
        }
        updatedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getBusinessName() {
        return businessName;
    }

    public void setBusinessName(String businessName) {
        this.businessName = businessName;
    }

    public String getLegalId() {
        return legalId;
    }

    public void setLegalId(String legalId) {
        this.legalId = legalId;
    }

    public String getBusinessAddress() {
        return businessAddress;
    }

    public void setBusinessAddress(String businessAddress) {
        this.businessAddress = businessAddress;
    }

    public String getDeliveryEstimate() {
        return deliveryEstimate;
    }

    public void setDeliveryEstimate(String deliveryEstimate) {
        this.deliveryEstimate = deliveryEstimate;
    }

    public String getReceiptMessage() {
        return receiptMessage;
    }

    public void setReceiptMessage(String receiptMessage) {
        this.receiptMessage = receiptMessage;
    }

    public String getAdvisor1Name() {
        return advisor1Name;
    }

    public void setAdvisor1Name(String advisor1Name) {
        this.advisor1Name = advisor1Name;
    }

    public String getAdvisor1Phone() {
        return advisor1Phone;
    }

    public void setAdvisor1Phone(String advisor1Phone) {
        this.advisor1Phone = advisor1Phone;
    }

    public Boolean getAdvisor1Active() {
        return advisor1Active;
    }

    public void setAdvisor1Active(Boolean advisor1Active) {
        this.advisor1Active = advisor1Active;
    }

    public String getAdvisor2Name() {
        return advisor2Name;
    }

    public void setAdvisor2Name(String advisor2Name) {
        this.advisor2Name = advisor2Name;
    }

    public String getAdvisor2Phone() {
        return advisor2Phone;
    }

    public void setAdvisor2Phone(String advisor2Phone) {
        this.advisor2Phone = advisor2Phone;
    }

    public Boolean getAdvisor2Active() {
        return advisor2Active;
    }

    public void setAdvisor2Active(Boolean advisor2Active) {
        this.advisor2Active = advisor2Active;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }
}
