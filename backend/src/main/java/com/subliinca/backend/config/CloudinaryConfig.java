package com.subliinca.backend.config;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class CloudinaryConfig {

    private static final Logger log = LoggerFactory.getLogger(CloudinaryConfig.class);

    @Value("${cloudinary.cloud-name:}")
    private String cloudName;

    @Value("${cloudinary.api-key:}")
    private String apiKey;

    @Value("${cloudinary.api-secret:}")
    private String apiSecret;

    @Bean
    public Cloudinary cloudinary() {
        String cleanCloudName = cloudName == null ? "" : cloudName.trim();
        String cleanApiKey = apiKey == null ? "" : apiKey.trim();
        String cleanApiSecret = apiSecret == null ? "" : apiSecret.trim();

        log.info(
                "Cloudinary inicializado: cloudName='{}' (len={}), apiKey configurado={} (len={}), apiSecret configurado={} (len={})",
                cleanCloudName,
                cleanCloudName.length(),
                !cleanApiKey.isEmpty(),
                cleanApiKey.length(),
                !cleanApiSecret.isEmpty(),
                cleanApiSecret.length());

        return new Cloudinary(ObjectUtils.asMap(
                "cloud_name", cleanCloudName,
                "api_key", cleanApiKey,
                "api_secret", cleanApiSecret,
                "secure", true
        ));
    }
}
