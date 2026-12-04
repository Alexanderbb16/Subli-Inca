# syntax=docker/dockerfile:1

# ==============================================================================
# Etapa 1: Build con Maven + Eclipse Temurin Java 21 (según backend/pom.xml)
# ==============================================================================
FROM maven:3.9-eclipse-temurin-21-alpine AS build

WORKDIR /app

# Cachear dependencias antes de copiar el código fuente
COPY pom.xml ./
RUN mvn -B dependency:go-offline

COPY src ./src
RUN mvn -B clean package -DskipTests

# ==============================================================================
# Etapa 2: Runtime ligero para producción (Railway / Render / VPS)
# ==============================================================================
FROM eclipse-temurin:21-jre-alpine

WORKDIR /app

RUN addgroup -S subli && adduser -S subli -G subli \
    && mkdir -p /app/uploads \
    && chown -R subli:subli /app

COPY --from=build --chown=subli:subli /app/target/*.jar /app/app.jar

USER subli

ENV PORT=8080 \
    JAVA_OPTS="-XX:+UseContainerSupport -XX:MaxRAMPercentage=75.0"

EXPOSE 8080

ENTRYPOINT ["sh", "-c", "exec java ${JAVA_OPTS} -Dserver.port=${PORT:-8080} -jar /app/app.jar"]
