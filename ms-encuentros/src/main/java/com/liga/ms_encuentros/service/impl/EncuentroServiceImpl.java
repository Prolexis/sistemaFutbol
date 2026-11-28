package com.liga.ms_encuentros.service.impl;

import com.liga.ms_encuentros.client.EquipoClient;
import com.liga.ms_encuentros.dto.EncuentroRequestDTO;
import com.liga.ms_encuentros.dto.EncuentroResponseDTO;
import com.liga.ms_encuentros.dto.EquipoDTO;
import com.liga.ms_encuentros.entity.Encuentro;
import com.liga.ms_encuentros.exception.RecursoNoEncontradoException;
import com.liga.ms_encuentros.exception.ReglaDeNegocioException;
import com.liga.ms_encuentros.repository.EncuentroRepository;
import com.liga.ms_encuentros.service.EncuentroService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional
public class EncuentroServiceImpl implements EncuentroService {

    private static final Set<String> ESTADOS_VALIDOS = Set.of(
            "PROGRAMADO", "EN_JUEGO", "FINALIZADO", "SUSPENDIDO"
    );

    private final EncuentroRepository encuentroRepository;
    private final EquipoClient equipoClient;

    public EncuentroServiceImpl(EncuentroRepository encuentroRepository, EquipoClient equipoClient) {
        this.encuentroRepository = encuentroRepository;
        this.equipoClient = equipoClient;
    }

    @Override
    public EncuentroResponseDTO registrarEncuentro(EncuentroRequestDTO request) {
        validarReglasEncuentro(request);

        EquipoDTO local = equipoClient.obtenerEquipoPorId(request.getEquipoLocalId());
        EquipoDTO visitante = equipoClient.obtenerEquipoPorId(request.getEquipoVisitanteId());

        Encuentro encuentro = new Encuentro();
        aplicarDatosEncuentro(encuentro, request, local, visitante);

        Encuentro guardado = encuentroRepository.save(encuentro);
        return mapToResponseDTO(guardado, local, visitante);
    }

    @Override
    @Transactional(readOnly = true)
    public List<EncuentroResponseDTO> listarEncuentros() {
        List<Encuentro> encuentros = encuentroRepository.findAllByOrderByFechaDescIdDesc();
        return mapListWithEquipos(encuentros);
    }

    @Override
    @Transactional(readOnly = true)
    public List<EncuentroResponseDTO> listarEncuentrosFiltrados(Long equipoId, LocalDate fechaInicio, LocalDate fechaFin) {
        List<Encuentro> encuentros;

        boolean tieneEquipo = equipoId != null;
        boolean tieneFechas = fechaInicio != null && fechaFin != null;

        if (tieneEquipo && tieneFechas) {
            encuentros = encuentroRepository.findByEquipoIdAndFechaBetween(equipoId, fechaInicio, fechaFin);
        } else if (tieneEquipo) {
            encuentros = encuentroRepository.findByEquipoLocalIdOrEquipoVisitanteIdOrderByFechaDescIdDesc(equipoId, equipoId);
        } else if (tieneFechas) {
            encuentros = encuentroRepository.findByFechaBetweenOrderByFechaDescIdDesc(fechaInicio, fechaFin);
        } else {
            encuentros = encuentroRepository.findAllByOrderByFechaDescIdDesc();
        }

        return mapListWithEquipos(encuentros);
    }

    @Override
    @Transactional(readOnly = true)
    public EncuentroResponseDTO obtenerEncuentroPorId(Long id) {
        Encuentro encuentro = encuentroRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("No se encontró el encuentro con ID: " + id));

        EquipoDTO local = resolverEquipoSeguro(encuentro.getEquipoLocalId());
        EquipoDTO visitante = resolverEquipoSeguro(encuentro.getEquipoVisitanteId());
        return mapToResponseDTO(encuentro, local, visitante);
    }

    @Override
    public EncuentroResponseDTO actualizarEncuentro(Long id, EncuentroRequestDTO request) {
        Encuentro encuentro = encuentroRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("No se encontró el encuentro con ID: " + id));

        validarReglasEncuentro(request);

        EquipoDTO local = equipoClient.obtenerEquipoPorId(request.getEquipoLocalId());
        EquipoDTO visitante = equipoClient.obtenerEquipoPorId(request.getEquipoVisitanteId());

        aplicarDatosEncuentro(encuentro, request, local, visitante);

        Encuentro actualizado = encuentroRepository.save(encuentro);
        return mapToResponseDTO(actualizado, local, visitante);
    }

    @Override
    public void eliminarEncuentro(Long id) {
        if (!encuentroRepository.existsById(id)) {
            throw new RecursoNoEncontradoException("No se encontró el encuentro con ID: " + id);
        }
        encuentroRepository.deleteById(id);
    }

    @Override
    @Transactional(readOnly = true)
    public List<EncuentroResponseDTO> obtenerEncuentrosRecientes() {
        List<Encuentro> recientes = encuentroRepository.findTop5ByOrderByIdDesc();
        return mapListWithEquipos(recientes);
    }

    private void validarReglasEncuentro(EncuentroRequestDTO request) {
        if (request.getEquipoLocalId() == null || request.getEquipoVisitanteId() == null) {
            throw new ReglaDeNegocioException("Debe seleccionar tanto el equipo local como el equipo visitante.");
        }

        if (request.getEquipoLocalId().equals(request.getEquipoVisitanteId())) {
            throw new ReglaDeNegocioException("Un equipo no puede enfrentarse a sí mismo.");
        }

        if (request.getGolesLocal() == null || request.getGolesLocal() < 0) {
            throw new ReglaDeNegocioException("Los goles del equipo local deben ser mayores o iguales a 0.");
        }

        if (request.getGolesVisitante() == null || request.getGolesVisitante() < 0) {
            throw new ReglaDeNegocioException("Los goles del equipo visitante deben ser mayores o iguales a 0.");
        }

        if (request.getFecha() == null) {
            throw new ReglaDeNegocioException("La fecha del encuentro es obligatoria.");
        }

        if (request.getEstado() != null && !request.getEstado().isBlank()) {
            String estadoNorm = request.getEstado().trim().toUpperCase();
            if (!ESTADOS_VALIDOS.contains(estadoNorm)) {
                throw new ReglaDeNegocioException(
                        "Estado inválido. Valores permitidos: PROGRAMADO, EN_JUEGO, FINALIZADO, SUSPENDIDO.");
            }
        }
    }

    private void aplicarDatosEncuentro(Encuentro encuentro, EncuentroRequestDTO request,
                                       EquipoDTO local, EquipoDTO visitante) {
        String nombreLocal = local.getNombre() != null ? local.getNombre() : "Equipo " + local.getId();
        String estadoFinal = (request.getEstado() != null && !request.getEstado().isBlank())
                ? request.getEstado().trim().toUpperCase()
                : "FINALIZADO";

        encuentro.setEquipoLocalId(local.getId());
        encuentro.setEquipoVisitanteId(visitante.getId());
        encuentro.setGolesLocal(request.getGolesLocal());
        encuentro.setGolesVisitante(request.getGolesVisitante());
        encuentro.setFecha(request.getFecha());
        encuentro.setHora(request.getHora() != null && !request.getHora().isBlank() ? request.getHora().trim() : "15:30");
        encuentro.setJornada(request.getJornada() != null ? request.getJornada() : 1);
        encuentro.setEstadio(request.getEstadio() != null && !request.getEstadio().isBlank()
                ? request.getEstadio().trim()
                : "Estadio " + nombreLocal);
        encuentro.setArbitro(request.getArbitro() != null && !request.getArbitro().isBlank()
                ? request.getArbitro().trim()
                : "Árbitro Oficial");
        encuentro.setEstado(estadoFinal);
        encuentro.setTarjetasAmarillasLocal(request.getTarjetasAmarillasLocal() != null ? request.getTarjetasAmarillasLocal() : 0);
        encuentro.setTarjetasAmarillasVisitante(request.getTarjetasAmarillasVisitante() != null ? request.getTarjetasAmarillasVisitante() : 0);
        encuentro.setTarjetasRojasLocal(request.getTarjetasRojasLocal() != null ? request.getTarjetasRojasLocal() : 0);
        encuentro.setTarjetasRojasVisitante(request.getTarjetasRojasVisitante() != null ? request.getTarjetasRojasVisitante() : 0);
        encuentro.setTirosLocal(request.getTirosLocal() != null ? request.getTirosLocal() : 0);
        encuentro.setTirosVisitante(request.getTirosVisitante() != null ? request.getTirosVisitante() : 0);
        encuentro.setPosesionLocal(request.getPosesionLocal() != null ? request.getPosesionLocal() : 50);
        encuentro.setPosesionVisitante(request.getPosesionVisitante() != null ? request.getPosesionVisitante() : 50);
    }

    private List<EncuentroResponseDTO> mapListWithEquipos(List<Encuentro> encuentros) {
        Map<Long, EquipoDTO> equiposMap = equipoClient.listarEquiposMap();
        return encuentros.stream()
                .map(e -> {
                    EquipoDTO local = equiposMap.getOrDefault(e.getEquipoLocalId(),
                            new EquipoDTO(e.getEquipoLocalId(), "Equipo #" + e.getEquipoLocalId(), null, null));
                    EquipoDTO visitante = equiposMap.getOrDefault(e.getEquipoVisitanteId(),
                            new EquipoDTO(e.getEquipoVisitanteId(), "Equipo #" + e.getEquipoVisitanteId(), null, null));
                    return mapToResponseDTO(e, local, visitante);
                })
                .collect(Collectors.toList());
    }

    private EquipoDTO resolverEquipoSeguro(Long equipoId) {
        try {
            return equipoClient.obtenerEquipoPorId(equipoId);
        } catch (RuntimeException ex) {
            return new EquipoDTO(equipoId, "Equipo #" + equipoId, null, null);
        }
    }

    private EncuentroResponseDTO mapToResponseDTO(Encuentro e, EquipoDTO local, EquipoDTO visitante) {
        String nombreLocal = local != null && local.getNombre() != null ? local.getNombre() : "Equipo #" + e.getEquipoLocalId();

        EncuentroResponseDTO dto = new EncuentroResponseDTO();
        dto.setId(e.getId());
        dto.setEquipoLocal(local);
        dto.setEquipoVisitante(visitante);
        dto.setGolesLocal(e.getGolesLocal());
        dto.setGolesVisitante(e.getGolesVisitante());
        dto.setFecha(e.getFecha());
        dto.setHora(e.getHora() != null ? e.getHora() : "15:30");
        dto.setJornada(e.getJornada() != null ? e.getJornada() : 1);
        dto.setEstadio(e.getEstadio() != null ? e.getEstadio() : "Estadio " + nombreLocal);
        dto.setArbitro(e.getArbitro() != null ? e.getArbitro() : "Árbitro Oficial");
        dto.setEstado(e.getEstado() != null ? e.getEstado() : "FINALIZADO");
        dto.setTarjetasAmarillasLocal(e.getTarjetasAmarillasLocal() != null ? e.getTarjetasAmarillasLocal() : 0);
        dto.setTarjetasAmarillasVisitante(e.getTarjetasAmarillasVisitante() != null ? e.getTarjetasAmarillasVisitante() : 0);
        dto.setTarjetasRojasLocal(e.getTarjetasRojasLocal() != null ? e.getTarjetasRojasLocal() : 0);
        dto.setTarjetasRojasVisitante(e.getTarjetasRojasVisitante() != null ? e.getTarjetasRojasVisitante() : 0);
        dto.setTirosLocal(e.getTirosLocal() != null ? e.getTirosLocal() : 0);
        dto.setTirosVisitante(e.getTirosVisitante() != null ? e.getTirosVisitante() : 0);
        dto.setPosesionLocal(e.getPosesionLocal() != null ? e.getPosesionLocal() : 50);
        dto.setPosesionVisitante(e.getPosesionVisitante() != null ? e.getPosesionVisitante() : 50);
        return dto;
    }
}
