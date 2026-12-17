package com.subliinca.backend;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface ReclamacionRepository extends JpaRepository<Reclamacion, Long> {

    List<Reclamacion> findAllByOrderByFechaRegistroDesc();

    Optional<Reclamacion> findTopByCodigoStartingWithOrderByCodigoDesc(String prefijo);
}
