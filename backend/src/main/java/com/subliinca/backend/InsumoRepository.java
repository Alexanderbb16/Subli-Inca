package com.subliinca.backend;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface InsumoRepository extends JpaRepository<Insumo, String> {
    List<Insumo> findAllByOrderByNombreAsc();
}
