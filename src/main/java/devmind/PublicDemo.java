package devmind;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Profile("cloud")
class PublicDemo {
    record Sample(String name, String text, String hint, String question, String task, String example) {}
    record Answer(String text, boolean fallback) {}
    private final Map<String, Sample> samples;
    private final Classifier classifier = new Classifier();
    private final ObjectMapper json;
    private final Budget budget;
    private final String key;
    private final String model;
    private final HttpClient client;
    private static final URI ENDPOINT = URI.create("https://api.groq.com/openai/v1/chat/completions");

    @org.springframework.beans.factory.annotation.Autowired
    PublicDemo(ObjectMapper json, @Value("${GROQ_API_KEY:}") String key, @Value("${devmind.model}") String model,
               @Value("${devmind.minute-limit}") int minute, @Value("${devmind.daily-limit}") int daily) throws IOException {
        this(json, key, model, minute, daily, HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
    }

    PublicDemo(ObjectMapper json, String key, String model, int minute, int daily, HttpClient client) throws IOException {
        this.client = client;
        this.json = json;
        this.key = key;
        this.model = model;
        budget = new Budget(Clock.systemUTC(), minute, daily);
        try (var data = new ClassPathResource("examples.json").getInputStream()) {
            samples = json.readValue(data, new TypeReference<>() {});
        }
    }

    @PostMapping("/api/demo/classify")
    Classifier.Prediction classify() {
        return classifier.predict(samples.get("log").text());
    }

    @PostMapping("/api/demo/{tool}")
    Answer run(@PathVariable("tool") String tool) {
        var sample = samples.get(tool);
        if (sample == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        var fallback = new Answer(sample.example(), true);
        if (key.isBlank() || !budget.acquire()) return fallback;
        try {
            var payload = Map.of("model", model, "temperature", 0.1, "max_completion_tokens", 1000,
                    "messages", List.of(Map.of("role", "system", "content", sample.task()),
                    Map.of("role", "user", "content", sample.text() + (sample.question() == null ? "" : "\n" + sample.question()))));
            var request = HttpRequest.newBuilder(ENDPOINT).timeout(Duration.ofSeconds(25))
                    .header("Content-Type", "application/json").header("Authorization", "Bearer " + key)
                    .POST(HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(payload))).build();
            var result = client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            return decode(result.statusCode(), result.body(), fallback);
        } catch (IOException | IllegalArgumentException e) {
            return fallback;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return fallback;
        }
    }

    private Answer decode(int status, String body, Answer fallback) throws IOException {
        if (status != 200) return fallback;
        var choice = json.readTree(body).path("choices").path(0);
        var text = choice.path("message").path("content").asText("");
        return text.isBlank() || !choice.path("finish_reason").asText().equals("stop") ? fallback : new Answer(text, false);
    }

    static final class Budget {
        private final Clock clock;
        private final int perMinute, perDay;
        private long minute, day;
        private int recent, today;

        Budget(Clock clock, int perMinute, int perDay) {
            this.clock = clock;
            this.perMinute = perMinute;
            this.perDay = perDay;
        }

        synchronized boolean acquire() {
            long now = clock.instant().getEpochSecond();
            if (now / 60 != minute) { minute = now / 60; recent = 0; }
            if (now / 86400 != day) { day = now / 86400; today = 0; }
            if (recent >= perMinute || today >= perDay) return false;
            recent++;
            today++;
            return true;
        }
    }
}
