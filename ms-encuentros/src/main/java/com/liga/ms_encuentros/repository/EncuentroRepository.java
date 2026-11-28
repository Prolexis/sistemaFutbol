package com.liga.ms_encuentros.repository;

import com.liga.ms_encuentros.entity.Encuentro;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface EncuentroRepository extends JpaRepository<Encuentro, Long> {

    List<Encuentro> findAllByOrderByFechaDescIdDesc();

    List<Encuentro> findByEquipoLocalIdOrEquipoVisitanteIdOrderByFechaDescIdDesc(
            Long equipoLocalId, Long equipoVisitanteId);

    List<Encuentro> findByFechaBetweenOrderByFechaDescIdDesc(
            LocalDate fechaInicio, LocalDate fechaFin);

    @Query("SELECT e FROM Encuentro e WHERE " +
           "(e.equipoLocalId = :equipoId OR e.equipoVisitanteId = :equipoId) " +
           "AND e.fecha BETWEEN :fechaInicio AND :fechaFin " +
           "ORDER BY e.fecha DESC, e.id DESC")
    List<Encuentro> findByEquipoIdAndFechaBetween(
            @Param("equipoId") Long equipoId,
            @Param("fechaInicio") LocalDate fechaInicio,
            @Param("fechaFin") LocalDate fechaFin);

    @Query("SELECT e FROM Encuentro e WHERE " +
           "(:equipoId IS NULL OR e.equipoLocalId = :equipoId OR e.equipoVisitanteId = :equipoId) " +
           "AND (:fechaInicio IS NULL OR e.fecha >= :fechaInicio) " +
           "AND (:fechaFin IS NULL OR e.fecha <= :fechaFin) " +
           "ORDER BY e.fecha DESC, e.id DESC")
    List<Encuentro> buscarFiltrados(
            @Param("equipoId") Long equipoId,
            @Param("fechaInicio") LocalDate fechaInicio,
            @Param("fechaFin") LocalDate fechaFin);

    List<Encuentro> findTop5ByOrderByIdDesc();
}
