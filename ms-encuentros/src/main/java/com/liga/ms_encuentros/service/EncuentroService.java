package com.liga.ms_encuentros.service;

import com.liga.ms_encuentros.dto.EncuentroRequestDTO;
import com.liga.ms_encuentros.dto.EncuentroResponseDTO;

import java.time.LocalDate;
import java.util.List;

public interface EncuentroService {

    EncuentroResponseDTO registrarEncuentro(EncuentroRequestDTO request);

    List<EncuentroResponseDTO> listarEncuentros();

    List<EncuentroResponseDTO> listarEncuentrosFiltrados(Long equipoId, LocalDate fechaInicio, LocalDate fechaFin);

    EncuentroResponseDTO obtenerEncuentroPorId(Long id);

    EncuentroResponseDTO actualizarEncuentro(Long id, EncuentroRequestDTO request);

    void eliminarEncuentro(Long id);

    List<EncuentroResponseDTO> obtenerEncuentrosRecientes();
}
