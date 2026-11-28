package com.liga.ms_encuentros.controller;

import com.liga.ms_encuentros.dto.EncuentroRequestDTO;
import com.liga.ms_encuentros.dto.EncuentroResponseDTO;
import com.liga.ms_encuentros.service.EncuentroService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/encuentros")
public class EncuentroController {

    private final EncuentroService encuentroService;

    public EncuentroController(EncuentroService encuentroService) {
        this.encuentroService = encuentroService;
    }

    @PostMapping
    public ResponseEntity<EncuentroResponseDTO> registrarEncuentro(@Valid @RequestBody EncuentroRequestDTO request) {
        EncuentroResponseDTO nuevoEncuentro = encuentroService.registrarEncuentro(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(nuevoEncuentro);
    }

    @GetMapping
    public ResponseEntity<List<EncuentroResponseDTO>> listarEncuentros(
            @RequestParam(required = false) Long equipoId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fechaInicio,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fechaFin) {

        boolean sinFiltros = equipoId == null && fechaInicio == null && fechaFin == null;
        if (sinFiltros) {
            return ResponseEntity.ok(encuentroService.listarEncuentros());
        }
        return ResponseEntity.ok(encuentroService.listarEncuentrosFiltrados(equipoId, fechaInicio, fechaFin));
    }

    @GetMapping("/recientes")
    public ResponseEntity<List<EncuentroResponseDTO>> obtenerEncuentrosRecientes() {
        return ResponseEntity.ok(encuentroService.obtenerEncuentrosRecientes());
    }

    @GetMapping("/{id}")
    public ResponseEntity<EncuentroResponseDTO> obtenerEncuentroPorId(@PathVariable Long id) {
        return ResponseEntity.ok(encuentroService.obtenerEncuentroPorId(id));
    }

    @PutMapping("/{id}")
    public ResponseEntity<EncuentroResponseDTO> actualizarEncuentro(
            @PathVariable Long id,
            @Valid @RequestBody EncuentroRequestDTO request) {
        return ResponseEntity.ok(encuentroService.actualizarEncuentro(id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminarEncuentro(@PathVariable Long id) {
        encuentroService.eliminarEncuentro(id);
        return ResponseEntity.noContent().build();
    }
}
