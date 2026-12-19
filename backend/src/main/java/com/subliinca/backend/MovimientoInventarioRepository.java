package com.subliinca.backend;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface MovimientoInventarioRepository extends JpaRepository<MovimientoInventario, String> {
    List<MovimientoInventario> findAllByOrderByFechaCreacionDesc();
    void deleteByPedidoId(String pedidoId);
    void deleteByPedidoCodigo(String pedidoCodigo);
}
