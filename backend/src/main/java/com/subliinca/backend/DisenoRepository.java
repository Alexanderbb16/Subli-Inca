package com.subliinca.backend;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface DisenoRepository extends JpaRepository<Diseno, String> {

    List<Diseno> findAllByOrderByFechaCreacionDesc();
}
