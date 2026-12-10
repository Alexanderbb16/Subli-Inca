package com.subliinca.backend;

import java.util.List;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class ProductoSchemaMigration implements CommandLineRunner {

    private static final List<String> LONGTEXT_COLUMNS = List.of(
            "imagen",
            "imagen_url",
            "galeria_json",
            "imagenes_adicionales",
            "variantes_json",
            "tallas",
            "colores_json",
            "colores",
            "precios_tallas_json");

    private final ObjectProvider<JdbcTemplate> jdbcTemplateProvider;

    public ProductoSchemaMigration(ObjectProvider<JdbcTemplate> jdbcTemplateProvider) {
        this.jdbcTemplateProvider = jdbcTemplateProvider;
    }

    @Override
    public void run(String... args) {
        JdbcTemplate jdbcTemplate = jdbcTemplateProvider.getIfAvailable();
        if (jdbcTemplate == null) {
            return;
        }
        for (String column : LONGTEXT_COLUMNS) {
            try {
                jdbcTemplate.execute("ALTER TABLE productos MODIFY COLUMN " + column + " LONGTEXT");
            } catch (Exception ignored) {
                // Ignora si la columna no existe en este esquema o si ya es compatible.
            }
        }
        try {
            jdbcTemplate.execute("ALTER TABLE productos ADD COLUMN precio_anterior DOUBLE NULL");
        } catch (Exception ignored) {
            // Ignora si la columna ya existe.
        }
        try {
            jdbcTemplate.execute("ALTER TABLE productos ADD COLUMN precios_tallas_json LONGTEXT NULL");
        } catch (Exception ignored) {
            // Ignora si la columna ya existe.
        }
    }
}
