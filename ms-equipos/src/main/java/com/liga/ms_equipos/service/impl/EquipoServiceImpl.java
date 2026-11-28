package com.liga.ms_equipos.service.impl;

import com.liga.ms_equipos.dto.EquipoDTO;
import com.liga.ms_equipos.entity.Equipo;
import com.liga.ms_equipos.exception.RecursoNoEncontradoException;
import com.liga.ms_equipos.exception.ReglaDeNegocioException;
import com.liga.ms_equipos.repository.EquipoRepository;
import com.liga.ms_equipos.service.EquipoService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

@Service
@Transactional
public class EquipoServiceImpl implements EquipoService {

    private final EquipoRepository equipoRepository;

    public EquipoServiceImpl(EquipoRepository equipoRepository) {
        this.equipoRepository = equipoRepository;
    }

    @Override
    public EquipoDTO crearEquipo(EquipoDTO equipoDTO) {
        String nombreTrimmed = equipoDTO.getNombre().trim();
        String ciudadTrimmed = equipoDTO.getCiudad().trim();
        String estadioTrimmed = equipoDTO.getEstadio() != null ? equipoDTO.getEstadio().trim() : null;

        if (equipoRepository.existsByNombreIgnoreCase(nombreTrimmed)) {
            throw new ReglaDeNegocioException("Ya existe un equipo registrado con el nombre: " + nombreTrimmed);
        }

        Equipo equipo = new Equipo();
        equipo.setNombre(nombreTrimmed);
        equipo.setCiudad(ciudadTrimmed);
        equipo.setEstadio(estadioTrimmed);

        Equipo guardado = equipoRepository.save(equipo);
        return mapToDTO(guardado);
    }

    @Override
    @Transactional(readOnly = true)
    public List<EquipoDTO> listarEquipos() {
        return equipoRepository.findAllByOrderByNombreAsc().stream()
                .map(this::mapToDTO)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public EquipoDTO obtenerEquipoPorId(Long id) {
        Equipo equipo = equipoRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("No se encontró el equipo con ID: " + id));
        return mapToDTO(equipo);
    }

    @Override
    public EquipoDTO actualizarEquipo(Long id, EquipoDTO equipoDTO) {
        Equipo equipo = equipoRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("No se encontró el equipo con ID: " + id));

        String nuevoNombre = equipoDTO.getNombre().trim();
        String nuevaCiudad = equipoDTO.getCiudad().trim();
        String nuevoEstadio = equipoDTO.getEstadio() != null ? equipoDTO.getEstadio().trim() : null;

        if (equipoRepository.existsByNombreIgnoreCaseAndIdNot(nuevoNombre, id)) {
            throw new ReglaDeNegocioException("Ya existe otro equipo registrado con el nombre: " + nuevoNombre);
        }

        equipo.setNombre(nuevoNombre);
        equipo.setCiudad(nuevaCiudad);
        equipo.setEstadio(nuevoEstadio);

        Equipo actualizado = equipoRepository.save(equipo);
        return mapToDTO(actualizado);
    }

    @Override
    public void eliminarEquipo(Long id) {
        if (!equipoRepository.existsById(id)) {
            throw new RecursoNoEncontradoException("No se encontró el equipo con ID: " + id);
        }
        equipoRepository.deleteById(id);
    }

    @Override
    @Transactional(readOnly = true)
    public List<EquipoDTO> buscarPorNombre(String nombre) {
        return equipoRepository.findByNombreContainingIgnoreCase(nombre).stream()
                .map(this::mapToDTO)
                .collect(Collectors.toList());
    }

    private EquipoDTO mapToDTO(Equipo equipo) {
        return new EquipoDTO(
                equipo.getId(),
                equipo.getNombre(),
                equipo.getCiudad(),
                equipo.getEstadio(),
                equipo.getCreatedAt()
        );
    }
}
