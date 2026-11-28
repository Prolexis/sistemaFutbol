package com.liga.ms_equipos.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;

public class EquipoDTO {

    private Long id;

    @NotBlank(message = "El nombre del equipo no puede estar vacío.")
    @Size(min = 2, max = 100, message = "El nombre del equipo debe tener entre 2 y 100 caracteres.")
    private String nombre;

    @NotBlank(message = "La ciudad del equipo no puede estar vacía.")
    @Size(min = 2, max = 100, message = "La ciudad debe tener entre 2 y 100 caracteres.")
    private String ciudad;

    @Size(max = 150, message = "El estadio no puede superar los 150 caracteres.")
    private String estadio;

    private LocalDateTime createdAt;

    public EquipoDTO() {
    }

    public EquipoDTO(Long id, String nombre, String ciudad, String estadio, LocalDateTime createdAt) {
        this.id = id;
        this.nombre = nombre;
        this.ciudad = ciudad;
        this.estadio = estadio;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getNombre() {
        return nombre;
    }

    public void setNombre(String nombre) {
        this.nombre = nombre;
    }

    public String getCiudad() {
        return ciudad;
    }

    public void setCiudad(String ciudad) {
        this.ciudad = ciudad;
    }

    public String getEstadio() {
        return estadio;
    }

    public void setEstadio(String estadio) {
        this.estadio = estadio;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
}
