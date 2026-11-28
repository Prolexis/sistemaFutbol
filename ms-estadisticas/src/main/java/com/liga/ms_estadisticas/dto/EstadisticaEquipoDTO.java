package com.liga.ms_estadisticas.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

public class EstadisticaEquipoDTO {

    private Long equipoId;
    private String equipoNombre;

    @JsonProperty("PJ")
    private Integer pj;

    @JsonProperty("PG")
    private Integer pg;

    @JsonProperty("PE")
    private Integer pe;

    @JsonProperty("PP")
    private Integer pp;

    @JsonProperty("GF")
    private Integer gf;

    @JsonProperty("GC")
    private Integer gc;

    private Integer diferenciaGoles;
    private Integer puntos;
    private List<String> racha;

    public EstadisticaEquipoDTO() {
    }

    public Long getEquipoId() {
        return equipoId;
    }

    public void setEquipoId(Long equipoId) {
        this.equipoId = equipoId;
    }

    public String getEquipoNombre() {
        return equipoNombre;
    }

    public void setEquipoNombre(String equipoNombre) {
        this.equipoNombre = equipoNombre;
    }

    public Integer getPj() {
        return pj;
    }

    public void setPj(Integer pj) {
        this.pj = pj;
    }

    public Integer getPg() {
        return pg;
    }

    public void setPg(Integer pg) {
        this.pg = pg;
    }

    public Integer getPe() {
        return pe;
    }

    public void setPe(Integer pe) {
        this.pe = pe;
    }

    public Integer getPp() {
        return pp;
    }

    public void setPp(Integer pp) {
        this.pp = pp;
    }

    public Integer getGf() {
        return gf;
    }

    public void setGf(Integer gf) {
        this.gf = gf;
    }

    public Integer getGc() {
        return gc;
    }

    public void setGc(Integer gc) {
        this.gc = gc;
    }

    public Integer getDiferenciaGoles() {
        return diferenciaGoles;
    }

    public void setDiferenciaGoles(Integer diferenciaGoles) {
        this.diferenciaGoles = diferenciaGoles;
    }

    public Integer getPuntos() {
        return puntos;
    }

    public void setPuntos(Integer puntos) {
        this.puntos = puntos;
    }

    public List<String> getRacha() {
        return racha;
    }

    public void setRacha(List<String> racha) {
        this.racha = racha;
    }
}
