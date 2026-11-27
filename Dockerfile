FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app

ENV ASPNETCORE_ENVIRONMENT=Production \
    Game__DataDir=/tmp/yearendranch-data

COPY app/ ./
COPY start-render.sh ./
USER $APP_UID

EXPOSE 10000
ENTRYPOINT ["/bin/sh", "/app/start-render.sh"]
