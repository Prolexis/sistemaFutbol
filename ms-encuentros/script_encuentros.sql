-- =====================================================================
-- MICROSERVICIO MS-ENCUENTROS - SCRIPT DDL Y DML
-- Base de Datos: bd_encuentros (MySQL 8.0+ / MariaDB 10.4+)
-- Sin llaves foráneas directas a bd_equipos.equipos (integridad vía MS-EQUIPOS)
-- =====================================================================

CREATE DATABASE IF NOT EXISTS bd_encuentros
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE bd_encuentros;

CREATE TABLE IF NOT EXISTS encuentros (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    equipo_local_id BIGINT NOT NULL,
    equipo_visitante_id BIGINT NOT NULL,
    goles_local INT NOT NULL DEFAULT 0,
    goles_visitante INT NOT NULL DEFAULT 0,
    fecha DATE NOT NULL,
    hora VARCHAR(10),
    jornada INT,
    estadio VARCHAR(150),
    arbitro VARCHAR(100),
    estado VARCHAR(30),
    tarjetas_amarillas_local INT DEFAULT 0,
    tarjetas_amarillas_visitante INT DEFAULT 0,
    tarjetas_rojas_local INT DEFAULT 0,
    tarjetas_rojas_visitante INT DEFAULT 0,
    tiros_local INT DEFAULT 0,
    tiros_visitante INT DEFAULT 0,
    posesion_local INT DEFAULT 50,
    posesion_visitante INT DEFAULT 50,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_equipos_distintos CHECK (equipo_local_id <> equipo_visitante_id),
    CONSTRAINT chk_goles_local_positivos CHECK (goles_local >= 0),
    CONSTRAINT chk_goles_visitante_positivos CHECK (goles_visitante >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Datos iniciales de prueba (IDs corresponden a los equipos de bd_equipos)
INSERT IGNORE INTO encuentros (
    id, equipo_local_id, equipo_visitante_id, goles_local, goles_visitante,
    fecha, hora, jornada, estadio, arbitro, estado
) VALUES
(1, 1, 2, 2, 1, '2026-09-01', '15:30', 1, 'Estadio Monumental U', 'Diego Haro', 'FINALIZADO'),
(2, 3, 4, 3, 0, '2026-09-05', '15:30', 1, 'Estadio Alberto Gallardo', 'Kevin Ortega', 'FINALIZADO'),
(3, 5, 6, 1, 1, '2026-09-10', '15:30', 1, 'Estadio Garcilaso de la Vega', 'Víctor Hugo Carrillo', 'FINALIZADO'),
(4, 2, 3, 2, 2, '2026-09-15', '15:30', 2, 'Estadio Alejandro Villanueva', 'Bruno Pérez', 'FINALIZADO'),
(5, 4, 1, 1, 0, '2026-09-18', '15:30', 2, 'Estadio Monumental de la UNSA', 'Michael Espinoza', 'FINALIZADO'),
(6, 6, 2, 0, 2, '2026-09-22', '15:30', 2, 'Estadio Mansiche', 'Diego Haro', 'FINALIZADO');

SELECT * FROM encuentros;
