package com.subliinca.backend;

import com.subliinca.backend.service.ProductoCloudinaryMigrationService;
import com.subliinca.backend.service.ProductoCloudinaryMigrationService.MigrationSummary;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/productos/admin")
public class ProductoCloudinaryMigrationController {

    private final ProductoCloudinaryMigrationService migrationService;

    public ProductoCloudinaryMigrationController(ProductoCloudinaryMigrationService migrationService) {
        this.migrationService = migrationService;
    }

    @PostMapping("/migrar-cloudinary")
    public ResponseEntity<?> migrarProductosACloudinary() {
        try {
            MigrationSummary summary = migrationService.migrarImagenesAProductosCloudinary();
            return ResponseEntity.ok(summary);
        } catch (IllegalStateException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", e.getMessage()));
        }
    }
}
