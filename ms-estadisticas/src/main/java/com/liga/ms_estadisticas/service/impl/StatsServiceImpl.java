package com.liga.ms_estadisticas.service.impl;

import com.liga.ms_estadisticas.client.EncuentroClient;
import com.liga.ms_estadisticas.client.EquipoClient;
import com.liga.ms_estadisticas.dto.EncuentroDTO;
import com.liga.ms_estadisticas.dto.EquipoDTO;
import com.liga.ms_estadisticas.dto.EstadisticaEquipoDTO;
import com.liga.ms_estadisticas.dto.ResumenTorneoDTO;
import com.liga.ms_estadisticas.dto.TablaPosicionDTO;
import com.liga.ms_estadisticas.service.StatsService;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class StatsServiceImpl implements StatsService {

    private final EquipoClient equipoClient;
    private final EncuentroClient encuentroClient;

    public StatsServiceImpl(EquipoClient equipoClient, EncuentroClient encuentroClient) {
        this.equipoClient = equipoClient;
        this.encuentroClient = encuentroClient;
    }

    @Override
    public List<TablaPosicionDTO> obtenerTablaPosiciones() {
        List<EquipoDTO> todosEquipos = equipoClient.listarEquipos();
        List<EncuentroDTO> todosEncuentros = encuentroClient.listarEncuentros();

        Map<Long, TablaPosicionDTO> tablaMap = new HashMap<>();

        for (EquipoDTO eq : todosEquipos) {
            TablaPosicionDTO fila = new TablaPosicionDTO();
            fila.setEquipoId(eq.getId());
            fila.setEquipoNombre(eq.getNombre());
            fila.setCiudad(eq.getCiudad());
            fila.setPartidosJugados(0);
            fila.setPartidosGanados(0);
            fila.setPartidosEmpatados(0);
            fila.setPartidosPerdidos(0);
            fila.setGolesAFavor(0);
            fila.setGolesEnContra(0);
            fila.setDiferenciaGoles(0);
            fila.setPuntos(0);
            tablaMap.put(eq.getId(), fila);
        }

        for (EncuentroDTO match : todosEncuentros) {
            if (!computaParaEstadisticas(match)) {
                continue;
            }
            if (match.getEquipoLocal() == null || match.getEquipoVisitante() == null) {
                continue;
            }

            TablaPosicionDTO local = tablaMap.get(match.getEquipoLocal().getId());
            TablaPosicionDTO visitante = tablaMap.get(match.getEquipoVisitante().getId());
            if (local == null || visitante == null) {
                continue;
            }

            int gl = match.getGolesLocal() != null ? match.getGolesLocal() : 0;
            int gv = match.getGolesVisitante() != null ? match.getGolesVisitante() : 0;

            local.setPartidosJugados(local.getPartidosJugados() + 1);
            visitante.setPartidosJugados(visitante.getPartidosJugados() + 1);

            local.setGolesAFavor(local.getGolesAFavor() + gl);
            local.setGolesEnContra(local.getGolesEnContra() + gv);

            visitante.setGolesAFavor(visitante.getGolesAFavor() + gv);
            visitante.setGolesEnContra(visitante.getGolesEnContra() + gl);

            if (gl > gv) {
                local.setPartidosGanados(local.getPartidosGanados() + 1);
                local.setPuntos(local.getPuntos() + 3);
                visitante.setPartidosPerdidos(visitante.getPartidosPerdidos() + 1);
            } else if (gl < gv) {
                visitante.setPartidosGanados(visitante.getPartidosGanados() + 1);
                visitante.setPuntos(visitante.getPuntos() + 3);
                local.setPartidosPerdidos(local.getPartidosPerdidos() + 1);
            } else {
                local.setPartidosEmpatados(local.getPartidosEmpatados() + 1);
                local.setPuntos(local.getPuntos() + 1);
                visitante.setPartidosEmpatados(visitante.getPartidosEmpatados() + 1);
                visitante.setPuntos(visitante.getPuntos() + 1);
            }
        }

        for (TablaPosicionDTO fila : tablaMap.values()) {
            fila.setDiferenciaGoles(fila.getGolesAFavor() - fila.getGolesEnContra());
        }

        List<TablaPosicionDTO> clasificacion = new ArrayList<>(tablaMap.values());
        clasificacion.sort(
                Comparator.comparing(TablaPosicionDTO::getPuntos, Comparator.reverseOrder())
                        .thenComparing(TablaPosicionDTO::getDiferenciaGoles, Comparator.reverseOrder())
                        .thenComparing(TablaPosicionDTO::getGolesAFavor, Comparator.reverseOrder())
                        .thenComparing(TablaPosicionDTO::getEquipoNombre, Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER))
        );

        for (int i = 0; i < clasificacion.size(); i++) {
            clasificacion.get(i).setPosicion(i + 1);
        }

        return clasificacion;
    }

    @Override
    public EstadisticaEquipoDTO obtenerEstadisticasEquipo(Long equipoId) {
        EquipoDTO equipo = equipoClient.obtenerEquipoPorId(equipoId);
        List<EncuentroDTO> encuentros = encuentroClient.listarEncuentros();
        return calcularEstadisticasEquipo(equipo, encuentros);
    }

    @Override
    public ResumenTorneoDTO obtenerResumenTorneo() {
        List<EquipoDTO> equipos = equipoClient.listarEquipos();
        List<EncuentroDTO> encuentros = encuentroClient.listarEncuentros();

        List<EncuentroDTO> encuentrosComputables = encuentros.stream()
                .filter(this::computaParaEstadisticas)
                .collect(Collectors.toList());

        int totalPartidos = encuentrosComputables.size();
        int totalGoles = encuentrosComputables.stream()
                .mapToInt(e -> (e.getGolesLocal() != null ? e.getGolesLocal() : 0) +
                               (e.getGolesVisitante() != null ? e.getGolesVisitante() : 0))
                .sum();

        double promedio = 0.0;
        if (totalPartidos > 0) {
            promedio = Math.round(((double) totalGoles / totalPartidos) * 100.0) / 100.0;
        }

        String equipoMasGoleador = "N/A";
        int maxGoles = 0;

        String equipoMejorDefensa = "N/A";
        int minGolesRecibidos = Integer.MAX_VALUE;

        List<EstadisticaEquipoDTO> statsEquipos = new ArrayList<>();
        for (EquipoDTO equipo : equipos) {
            statsEquipos.add(calcularEstadisticasEquipo(equipo, encuentrosComputables));
        }

        for (EstadisticaEquipoDTO st : statsEquipos) {
            if (st.getGf() > maxGoles || equipoMasGoleador.equals("N/A")) {
                maxGoles = st.getGf();
                equipoMasGoleador = st.getEquipoNombre();
            }
        }

        List<EstadisticaEquipoDTO> equiposConPartidos = statsEquipos.stream()
                .filter(st -> st.getPj() > 0)
                .collect(Collectors.toList());

        List<EstadisticaEquipoDTO> poolDefensa = equiposConPartidos.isEmpty() ? statsEquipos : equiposConPartidos;

        for (EstadisticaEquipoDTO st : poolDefensa) {
            if (st.getGc() < minGolesRecibidos) {
                minGolesRecibidos = st.getGc();
                equipoMejorDefensa = st.getEquipoNombre();
            }
        }

        if (minGolesRecibidos == Integer.MAX_VALUE) {
            minGolesRecibidos = 0;
        }

        ResumenTorneoDTO resumen = new ResumenTorneoDTO();
        resumen.setTotalGoles(totalGoles);
        resumen.setPromedioGolesPorPartido(promedio);
        resumen.setEquipoMasGoleador(equipoMasGoleador);
        resumen.setGolesEquipoMasGoleador(maxGoles);
        resumen.setEquipoMejorDefensa(equipoMejorDefensa);
        resumen.setGolesRecibidosMejorDefensa(minGolesRecibidos);
        resumen.setTotalPartidos(totalPartidos);
        return resumen;
    }

    @Override
    public byte[] exportarPosicionesCsv() {
        List<TablaPosicionDTO> posiciones = obtenerTablaPosiciones();
        StringBuilder sb = new StringBuilder();

        sb.append('\ufeff');
        sb.append("Puesto,Equipo,Ciudad,PJ,PG,PE,PP,GF,GC,DIF,Puntos\n");

        for (TablaPosicionDTO pos : posiciones) {
            sb.append(pos.getPosicion() != null ? pos.getPosicion() : "").append(",");
            sb.append(escapeCsv(pos.getEquipoNombre())).append(",");
            sb.append(escapeCsv(pos.getCiudad())).append(",");
            sb.append(pos.getPartidosJugados() != null ? pos.getPartidosJugados() : 0).append(",");
            sb.append(pos.getPartidosGanados() != null ? pos.getPartidosGanados() : 0).append(",");
            sb.append(pos.getPartidosEmpatados() != null ? pos.getPartidosEmpatados() : 0).append(",");
            sb.append(pos.getPartidosPerdidos() != null ? pos.getPartidosPerdidos() : 0).append(",");
            sb.append(pos.getGolesAFavor() != null ? pos.getGolesAFavor() : 0).append(",");
            sb.append(pos.getGolesEnContra() != null ? pos.getGolesEnContra() : 0).append(",");
            sb.append(pos.getDiferenciaGoles() != null ? pos.getDiferenciaGoles() : 0).append(",");
            sb.append(pos.getPuntos() != null ? pos.getPuntos() : 0).append("\n");
        }

        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    private EstadisticaEquipoDTO calcularEstadisticasEquipo(EquipoDTO equipo, List<EncuentroDTO> todosEncuentros) {
        Long id = equipo.getId();

        List<EncuentroDTO> encuentrosEquipo = todosEncuentros.stream()
                .filter(this::computaParaEstadisticas)
                .filter(e -> (e.getEquipoLocal() != null && id.equals(e.getEquipoLocal().getId())) ||
                             (e.getEquipoVisitante() != null && id.equals(e.getEquipoVisitante().getId())))
                .sorted(Comparator
                        .comparing(EncuentroDTO::getFecha, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(EncuentroDTO::getId, Comparator.nullsLast(Comparator.naturalOrder())))
                .collect(Collectors.toList());

        int pj = 0;
        int pg = 0;
        int pe = 0;
        int pp = 0;
        int gf = 0;
        int gc = 0;
        int puntos = 0;
        List<String> rachaCompleta = new ArrayList<>();

        for (EncuentroDTO e : encuentrosEquipo) {
            boolean esLocal = e.getEquipoLocal() != null && id.equals(e.getEquipoLocal().getId());
            int gl = e.getGolesLocal() != null ? e.getGolesLocal() : 0;
            int gv = e.getGolesVisitante() != null ? e.getGolesVisitante() : 0;
            int gFavor = esLocal ? gl : gv;
            int gContra = esLocal ? gv : gl;

            pj++;
            gf += gFavor;
            gc += gContra;

            if (gFavor > gContra) {
                pg++;
                puntos += 3;
                rachaCompleta.add("G");
            } else if (gFavor == gContra) {
                pe++;
                puntos += 1;
                rachaCompleta.add("E");
            } else {
                pp++;
                rachaCompleta.add("P");
            }
        }

        List<String> ultimos5 = rachaCompleta.size() <= 5
                ? new ArrayList<>(rachaCompleta)
                : new ArrayList<>(rachaCompleta.subList(rachaCompleta.size() - 5, rachaCompleta.size()));

        EstadisticaEquipoDTO dto = new EstadisticaEquipoDTO();
        dto.setEquipoId(equipo.getId());
        dto.setEquipoNombre(equipo.getNombre());
        dto.setPj(pj);
        dto.setPg(pg);
        dto.setPe(pe);
        dto.setPp(pp);
        dto.setGf(gf);
        dto.setGc(gc);
        dto.setDiferenciaGoles(gf - gc);
        dto.setPuntos(puntos);
        dto.setRacha(ultimos5);
        return dto;
    }

    private boolean computaParaEstadisticas(EncuentroDTO match) {
        if (match == null) {
            return false;
        }
        String estado = match.getEstado();
        if (estado != null && (estado.equalsIgnoreCase("PROGRAMADO") || estado.equalsIgnoreCase("SUSPENDIDO"))) {
            return false;
        }
        return true;
    }

    private String escapeCsv(String valor) {
        if (valor == null) {
            return "\"\"";
        }
        if (valor.contains(",") || valor.contains("\"") || valor.contains("\n") || valor.contains("\r")) {
            return "\"" + valor.replace("\"", "\"\"") + "\"";
        }
        return "\"" + valor + "\"";
    }
}
