package com.subliinca.backend;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/configuracion")
public class ConfiguracionTallerController {

    private final ConfiguracionTallerRepository repository;

    public ConfiguracionTallerController(ConfiguracionTallerRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    @Transactional
    public Map<String, Object> obtenerConfiguracion() {
        ConfiguracionTaller config = obtenerOCrearConfiguracion();
        return construirRespuesta(config);
    }

    @PutMapping
    @Transactional
    public Map<String, Object> actualizarConfiguracion(@RequestBody Map<String, Object> payload) {
        if (payload == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El cuerpo de configuración es obligatorio.");
        }

        ConfiguracionTaller config = obtenerOCrearConfiguracion();

        if (payload.containsKey("businessName")) {
            String businessName = textoLimpio(payload.get("businessName"), 120);
            if (businessName.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El nombre del taller es obligatorio.");
            }
            config.setBusinessName(businessName);
        }
        if (payload.containsKey("legalId")) {
            config.setLegalId(textoLimpio(payload.get("legalId"), 60));
        }
        if (payload.containsKey("businessAddress")) {
            config.setBusinessAddress(textoLimpio(payload.get("businessAddress"), 200));
        }
        if (payload.containsKey("deliveryEstimate")) {
            config.setDeliveryEstimate(textoLimpio(payload.get("deliveryEstimate"), 120));
        }
        if (payload.containsKey("receiptMessage")) {
            config.setReceiptMessage(textoLimpio(payload.get("receiptMessage"), 400));
        }

        Object rawAdvisors = payload.get("whatsappAdvisors");
        if (rawAdvisors instanceof List<?> advisorsList && !advisorsList.isEmpty()) {
            if (advisorsList.get(0) instanceof Map<?, ?> a1) {
                String name1 = textoLimpio(a1.get("name"), 60);
                if (!name1.isEmpty()) {
                    config.setAdvisor1Name(name1);
                }
                String phone1 = normalizarTelefono(a1.get("number") != null ? a1.get("number") : a1.get("telefono"));
                if (phone1.isEmpty()) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El teléfono del asesor 1 no es válido.");
                }
                config.setAdvisor1Phone(phone1);
                config.setAdvisor1Active(extraerBooleano(a1.get("activo"), a1.get("active"), true));
            }
            if (advisorsList.size() > 1 && advisorsList.get(1) instanceof Map<?, ?> a2) {
                String name2 = textoLimpio(a2.get("name"), 60);
                if (!name2.isEmpty()) {
                    config.setAdvisor2Name(name2);
                }
                String phone2 = normalizarTelefono(a2.get("number") != null ? a2.get("number") : a2.get("telefono"));
                if (phone2.isEmpty()) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El teléfono del asesor 2 no es válido.");
                }
                config.setAdvisor2Phone(phone2);
                config.setAdvisor2Active(extraerBooleano(a2.get("activo"), a2.get("active"), true));
            }
        } else {
            if (payload.containsKey("whatsappAdvisor1")) {
                String phone1 = normalizarTelefono(payload.get("whatsappAdvisor1"));
                if (!phone1.isEmpty()) {
                    config.setAdvisor1Phone(phone1);
                }
            }
            if (payload.containsKey("whatsappAdvisor2")) {
                String phone2 = normalizarTelefono(payload.get("whatsappAdvisor2"));
                if (!phone2.isEmpty()) {
                    config.setAdvisor2Phone(phone2);
                }
            }
        }

        ConfiguracionTaller guardada = repository.save(config);
        return construirRespuesta(guardada);
    }

    private ConfiguracionTaller obtenerOCrearConfiguracion() {
        return repository.findById(ConfiguracionTaller.SINGLETON_ID)
                .orElseGet(() -> repository.save(ConfiguracionTaller.porDefecto()));
    }

    private Map<String, Object> construirRespuesta(ConfiguracionTaller config) {
        Map<String, Object> advisor1 = new LinkedHashMap<>();
        advisor1.put("id", "advisor1");
        advisor1.put("name", config.getAdvisor1Name());
        advisor1.put("number", config.getAdvisor1Phone());
        advisor1.put("activo", Boolean.TRUE.equals(config.getAdvisor1Active()));

        Map<String, Object> advisor2 = new LinkedHashMap<>();
        advisor2.put("id", "advisor2");
        advisor2.put("name", config.getAdvisor2Name());
        advisor2.put("number", config.getAdvisor2Phone());
        advisor2.put("activo", Boolean.TRUE.equals(config.getAdvisor2Active()));

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("businessName", config.getBusinessName());
        body.put("legalId", config.getLegalId() == null ? "" : config.getLegalId());
        body.put("businessAddress", config.getBusinessAddress() == null ? "" : config.getBusinessAddress());
        body.put("deliveryEstimate", config.getDeliveryEstimate() == null ? "" : config.getDeliveryEstimate());
        body.put("receiptMessage", config.getReceiptMessage() == null ? "" : config.getReceiptMessage());
        body.put("whatsapp", config.getAdvisor1Phone());
        body.put("whatsappAdvisor1", config.getAdvisor1Phone());
        body.put("whatsappAdvisor2", config.getAdvisor2Phone());
        body.put("whatsappAdvisors", List.of(advisor1, advisor2));
        body.put("updatedAt", config.getUpdatedAt());
        return body;
    }

    private String textoLimpio(Object value, int maxLen) {
        if (value == null) {
            return "";
        }
        String text = String.valueOf(value).trim();
        return text.length() > maxLen ? text.substring(0, maxLen) : text;
    }

    private String normalizarTelefono(Object value) {
        if (value == null) {
            return "";
        }
        String digits = String.valueOf(value).replaceAll("\\D", "");
        if (digits.length() == 9) {
            digits = "51" + digits;
        }
        if (digits.length() < 9 || digits.length() > 15) {
            return "";
        }
        return digits;
    }

    private boolean extraerBooleano(Object primary, Object fallback, boolean defaultValue) {
        if (primary instanceof Boolean b) {
            return b;
        }
        if (fallback instanceof Boolean b) {
            return b;
        }
        return defaultValue;
    }
}
