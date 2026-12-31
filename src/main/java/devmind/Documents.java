package devmind;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.stream.IntStream;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Profile("local & !cloud")
class Documents {
    private final EmbeddingModel model;
    private final java.util.concurrent.Semaphore parsing = new java.util.concurrent.Semaphore(1);

    Documents(EmbeddingModel model) {
        this.model = model;
    }

    @PostMapping(value = "/api/pdf", consumes = "multipart/form-data", produces = "text/plain;charset=UTF-8")
    String extract(@RequestParam("file") MultipartFile file) {
        if (file.getSize() > 2 * 1024 * 1024) throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE);
        if (!"application/pdf".equals(file.getContentType())) throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY);
        if (!parsing.tryAcquire()) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        try (var pdf = Loader.loadPDF(file.getBytes())) {
            if (pdf.getNumberOfPages() > 20) throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE);
            if (pdf.isEncrypted()) throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY);
            var stripper = new PDFTextStripper() {
                private int remaining = 30000;

                @Override protected void writeString(String text) throws IOException {
                    remaining -= text.length();
                    if (remaining < 0) throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE);
                    super.writeString(text);
                }
            };
            stripper.setPageEnd("\n\n");
            var text = stripper.getText(pdf).strip().replace("\r\n", "\n");
            if (text.isBlank()) throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY);
            if (text.length() > 30000) throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE);
            return text;
        } catch (IOException | IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY);
        } finally {
            parsing.release();
        }
    }

    record Source(int paragraph, String passage, double score) {}

    List<Source> retrieve(String document, String question) {
        var chunks = new ArrayList<String>();
        var paragraphs = new ArrayList<Integer>();
        int number = 0;
        for (String paragraph : document.split("\\n\\h*\\n+")) {
            number++;
            if (paragraph.isBlank()) continue;
            for (int start = 0; start < paragraph.length();) {
                int end = Math.min(start + 600, paragraph.length());
                if (end < paragraph.length()) {
                    int space = paragraph.lastIndexOf(' ', end);
                    if (space > start + 400) end = space;
                    if (Character.isHighSurrogate(paragraph.charAt(end - 1))) end--;
                }
                chunks.add(paragraph.substring(start, end));
                paragraphs.add(number);
                if (chunks.size() > 100) throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE);
                if (end == paragraph.length()) break;
                start = end - 60;
            }
        }
        var query = model.embed(question);
        var vectors = model.embed(chunks);
        return IntStream.range(0, chunks.size()).mapToObj(i -> new Source(paragraphs.get(i), chunks.get(i),
                cosine(query, vectors.get(i)))).filter(s -> s.score() >= 0.32)
                .sorted(Comparator.comparingDouble(Source::score).reversed()).limit(3).toList();
    }

    private static double cosine(float[] a, float[] b) {
        double dot = 0, aa = 0, bb = 0;
        for (int i = 0; i < a.length; i++) {
            dot += a[i] * b[i];
            aa += a[i] * a[i];
            bb += b[i] * b[i];
        }
        return aa == 0 || bb == 0 ? 0 : dot / Math.sqrt(aa * bb);
    }
}
