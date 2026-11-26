package com.subliinca.backend;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface GastoRepository extends JpaRepository<Gasto, String> {
    List<Gasto> findAllByOrderByFechaDesc();
}
