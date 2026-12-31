FROM node:22-bookworm-slim AS node
FROM gradle:9.8.2-jdk21 AS distribution
COPY --from=node /usr/local/ /usr/local/
WORKDIR /home/gradle/project
COPY --chown=gradle:gradle settings.gradle build.gradle package*.json tsconfig.json ./
RUN gradle --no-daemon installUi
COPY --chown=gradle:gradle ui/ ui/
COPY --chown=gradle:gradle src/ src/
RUN gradle --no-daemon test installDist

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=distribution /home/gradle/project/build/install/devmind/lib/ lib/
ENV SPRING_PROFILES_ACTIVE=cloud SERVER_ADDRESS=0.0.0.0
USER 10001:10001
EXPOSE 8181
HEALTHCHECK --interval=10s --timeout=4s --start-period=20s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:8181/ || exit 1
ENTRYPOINT ["java", "-cp", "lib/*", "devmind.DevMind"]
