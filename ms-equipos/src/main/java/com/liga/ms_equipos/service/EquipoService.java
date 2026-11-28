package com.liga.ms_equipos.service;

import com.liga.ms_equipos.dto.EquipoDTO;

import java.util.List;

public interface EquipoService {

    EquipoDTO crearEquipo(EquipoDTO equipoDTO);

    List<EquipoDTO> listarEquipos();

    EquipoDTO obtenerEquipoPorId(Long id);

    EquipoDTO actualizarEquipo(Long id, EquipoDTO equipoDTO);

    void eliminarEquipo(Long id);

    List<EquipoDTO> buscarPorNombre(String nombre);
}
