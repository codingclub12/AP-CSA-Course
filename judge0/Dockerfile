# Wraps the official Judge0 image for Railway. The image already includes
# Java 17, Python 3, and JavaScript (Node) runtimes. We just need to expose
# the right port and let Railway invoke ./scripts/server or ./scripts/workers
# depending on which service this Dockerfile is deployed as.
FROM judge0/judge0:1.13.1

# Railway provides $PORT; Judge0 listens on 2358 by default.
ENV RAILS_PORT=2358
EXPOSE 2358
