package com.liga.ms_equipos.repository;

import com.liga.ms_equipos.entity.Equipo;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface EquipoRepository extends JpaRepository<Equipo, Long> {

    boolean existsByNombreIgnoreCase(String nombre);

    boolean existsByNombreIgnoreCaseAndIdNot(String nombre, Long id);

    Optional<Equipo> findByNombreIgnoreCase(String nombre);

    List<Equipo> findAllByOrderByNombreAsc();

    List<Equipo> findByNombreContainingIgnoreCase(String nombre);
}
