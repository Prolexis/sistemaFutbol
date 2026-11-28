package com.liga.ms_estadisticas.dto;

public class ResumenTorneoDTO {

    private Integer totalGoles;
    private Double promedioGolesPorPartido;
    private String equipoMasGoleador;
    private Integer golesEquipoMasGoleador;
    private String equipoMejorDefensa;
    private Integer golesRecibidosMejorDefensa;
    private Integer totalPartidos;

    public ResumenTorneoDTO() {
    }

    public Integer getTotalGoles() {
        return totalGoles;
    }

    public void setTotalGoles(Integer totalGoles) {
        this.totalGoles = totalGoles;
    }

    public Double getPromedioGolesPorPartido() {
        return promedioGolesPorPartido;
    }

    public void setPromedioGolesPorPartido(Double promedioGolesPorPartido) {
        this.promedioGolesPorPartido = promedioGolesPorPartido;
    }

    public String getEquipoMasGoleador() {
        return equipoMasGoleador;
    }

    public void setEquipoMasGoleador(String equipoMasGoleador) {
        this.equipoMasGoleador = equipoMasGoleador;
    }

    public Integer getGolesEquipoMasGoleador() {
        return golesEquipoMasGoleador;
    }

    public void setGolesEquipoMasGoleador(Integer golesEquipoMasGoleador) {
        this.golesEquipoMasGoleador = golesEquipoMasGoleador;
    }

    public String getEquipoMejorDefensa() {
        return equipoMejorDefensa;
    }

    public void setEquipoMejorDefensa(String equipoMejorDefensa) {
        this.equipoMejorDefensa = equipoMejorDefensa;
    }

    public Integer getGolesRecibidosMejorDefensa() {
        return golesRecibidosMejorDefensa;
    }

    public void setGolesRecibidosMejorDefensa(Integer golesRecibidosMejorDefensa) {
        this.golesRecibidosMejorDefensa = golesRecibidosMejorDefensa;
    }

    public Integer getTotalPartidos() {
        return totalPartidos;
    }

    public void setTotalPartidos(Integer totalPartidos) {
        this.totalPartidos = totalPartidos;
    }
}
