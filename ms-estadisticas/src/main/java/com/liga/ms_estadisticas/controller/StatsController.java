package com.liga.ms_estadisticas.controller;

import com.liga.ms_estadisticas.dto.EstadisticaEquipoDTO;
import com.liga.ms_estadisticas.dto.ResumenTorneoDTO;
import com.liga.ms_estadisticas.dto.TablaPosicionDTO;
import com.liga.ms_estadisticas.service.StatsService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
public class StatsController {

    private final StatsService statsService;

    public StatsController(StatsService statsService) {
        this.statsService = statsService;
    }

    @GetMapping("/encuentros/tabla-posiciones")
    public ResponseEntity<List<TablaPosicionDTO>> obtenerTablaPosiciones() {
        return ResponseEntity.ok(statsService.obtenerTablaPosiciones());
    }

    @GetMapping("/equipos/{id}/estadisticas")
    public ResponseEntity<EstadisticaEquipoDTO> obtenerEstadisticasEquipo(@PathVariable Long id) {
        return ResponseEntity.ok(statsService.obtenerEstadisticasEquipo(id));
    }

    @GetMapping("/estadisticas/resumen")
    public ResponseEntity<ResumenTorneoDTO> obtenerResumenTorneo() {
        return ResponseEntity.ok(statsService.obtenerResumenTorneo());
    }

    @GetMapping(value = "/estadisticas/posiciones/export/csv", produces = "text/csv")
    public ResponseEntity<byte[]> exportarPosicionesCsv() {
        byte[] csvBytes = statsService.exportarPosicionesCsv();
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"posiciones.csv\"")
                .header(HttpHeaders.CONTENT_TYPE, "text/csv; charset=UTF-8")
                .body(csvBytes);
    }
}
