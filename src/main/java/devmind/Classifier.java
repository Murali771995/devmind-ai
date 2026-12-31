package devmind;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.core.io.ClassPathResource;

/** Multinomial naive Bayes over distinct diagnostic tokens, with uniform class priors. */
final class Classifier {
    private final Map<String, Map<String, Integer>> counts = new HashMap<>();
    private final Map<String, Integer> totals = new HashMap<>();
    private final Map<String, Integer> frequency = new HashMap<>();

    Classifier() throws IOException {
        var data = new ClassPathResource("training.tsv").getContentAsString(StandardCharsets.UTF_8);
        for (String row : data.lines().toList()) {
            var fields = row.split("\t", 2);
            var words = tokens(fields[1]);
            var category = counts.computeIfAbsent(fields[0], key -> new HashMap<>());
            totals.merge(fields[0], words.size(), Integer::sum);
            for (String word : words) {
                category.merge(word, 1, Integer::sum);
                frequency.merge(word, 1, Integer::sum);
            }
        }
    }

    static Set<String> tokens(String text) {
        return Arrays.stream(text.toLowerCase(Locale.ROOT).split("[^a-z0-9]+"))
                .filter(w -> w.length() > 2 && !STOP.contains(w)).collect(Collectors.toSet());
    }

    private static final Set<String> STOP = Set.of("java", "the", "and", "for", "not", "could", "how", "what",
            "are", "does", "from", "with", "this", "failed", "can", "which", "when", "should", "why");

    record Prediction(String category, List<String> evidence) {}

    Prediction predict(String input) {
        var words = tokens(input);
        words.retainAll(frequency.keySet());
        var scores = new HashMap<String, Double>();
        counts.forEach((name, histogram) -> scores.put(name, words.stream().mapToDouble(word ->
                Math.log((histogram.getOrDefault(word, 0) + 0.25) / (totals.get(name) + frequency.size() * 0.25))).sum()));
        var ranked = scores.entrySet().stream().sorted(Map.Entry.<String, Double>comparingByValue().reversed()).toList();
        var best = ranked.getFirst();
        var evidence = words.stream().filter(counts.get(best.getKey())::containsKey).sorted().toList();
        if (best.getValue() - ranked.get(1).getValue() < 1 || (evidence.size() == 1 && !evidence.getFirst().endsWith("exception")
                && !evidence.getFirst().endsWith("error") && !evidence.contains("oomkilled"))) {
            return new Prediction("Unclear", List.of());
        }
        return new Prediction(best.getKey(), evidence);
    }
}
