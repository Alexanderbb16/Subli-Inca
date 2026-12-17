package com.subliinca.backend;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ProductoRepository extends JpaRepository<Producto, Long> {
    List<Producto> findByActivoTrue();

    @Query("SELECT p.id FROM Producto p ORDER BY p.id ASC")
    List<Long> findAllIds();
}
