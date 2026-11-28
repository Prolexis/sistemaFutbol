package com.liga.ms_estadisticas.service;

import com.liga.ms_estadisticas.dto.EstadisticaEquipoDTO;
import com.liga.ms_estadisticas.dto.ResumenTorneoDTO;
import com.liga.ms_estadisticas.dto.TablaPosicionDTO;

import java.util.List;

public interface StatsService {

    List<TablaPosicionDTO> obtenerTablaPosiciones();

    EstadisticaEquipoDTO obtenerEstadisticasEquipo(Long equipoId);

    ResumenTorneoDTO obtenerResumenTorneo();

    byte[] exportarPosicionesCsv();
}
