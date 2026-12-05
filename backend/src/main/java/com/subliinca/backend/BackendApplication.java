package com.subliinca.backend;

import java.util.List;
import java.util.TimeZone;

import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class BackendApplication {

	public static void main(String[] args) {
		TimeZone.setDefault(TimeZone.getTimeZone("America/Lima"));
		SpringApplication.run(BackendApplication.class, args);
	}

	@Bean
	CommandLineRunner migrarCategoriasLegado(ProductoRepository productoRepository) {
		return args -> {
			List<Producto> productos = productoRepository.findAll();
			for (Producto producto : productos) {
				String categoria = producto.getCategoria();
				if (categoria != null && categoria.trim().equalsIgnoreCase("Termos")) {
					producto.setCategoria("Tomatodos");
					productoRepository.save(producto);
				}
			}
		};
	}

}
