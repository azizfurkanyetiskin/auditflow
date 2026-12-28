FROM node:24-bookworm-slim AS ui
WORKDIR /build/web
COPY web/package*.json ./
RUN npm ci --legacy-peer-deps
COPY web/ ./
RUN npm run build
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
COPY pom.xml .
COPY src src
COPY --from=ui /build/src/main/resources/static/ src/main/resources/static/
RUN mvn -B package
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /build/target/AuditFlow.jar .
USER 10001
EXPOSE 8787
ENTRYPOINT ["java","-jar","AuditFlow.jar"]
