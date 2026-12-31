package devmind;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import reactor.core.publisher.Flux;
import static org.mockito.Mockito.*;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;

class DevMindTest {
    @Test void testGeneratorStreamsJavaAndSignalsCompletion() throws Exception {
        var chat = mock(ChatModel.class);
        when(chat.stream(any(Prompt.class))).thenReturn(Flux.just("class DemoTest {", "}")
                .map(s -> new ChatResponse(List.of(new Generation(new AssistantMessage(s))))));
        var output = new MockHttpServletResponse();
        var json = new ObjectMapper();
        new LocalTools(json, chat, mock(Documents.class)).tests(new LocalTools.Input("class Demo {}", null), output);
        var lines = output.getContentAsString().lines().toList();
        assertEquals(3, lines.size());
        assertEquals("class DemoTest {", json.readTree(lines.getFirst()).get("text").asText());
        assertTrue(json.readTree(lines.getLast()).get("done").asBoolean());
    }

    @Test void retrievesSynonymByDirectionRatherThanMagnitude() {
        var model = mock(EmbeddingModel.class);
        when(model.embed("automobile")).thenReturn(new float[]{1, 0});
        when(model.embed("unrelated")).thenReturn(new float[]{-1, 0});
        when(model.embed(List.of("desk", "car"))).thenReturn(List.of(new float[]{2, 100}, new float[]{1, 0}));
        var documents = new Documents(model);
        var sources = documents.retrieve("desk\n\ncar", "automobile");
        assertEquals(1, sources.size());
        assertEquals(2, sources.getFirst().paragraph());
        assertTrue(documents.retrieve("desk\n\ncar", "unrelated").isEmpty());
    }

    @Test void rejectsInvalidPdf() {
        var file = new MockMultipartFile("file", "demo.pdf", "application/pdf", new byte[]{1, 2});
        assertEquals(422, assertThrows(ResponseStatusException.class,
                () -> new Documents(mock(EmbeddingModel.class)).extract(file)).getStatusCode().value());
    }

    @Test void rejectsEmptyAndOversizeText() {
        for (String text : new String[]{null, "    ", "x".repeat(8001)}) {
            assertThrows(ResponseStatusException.class, () -> new LocalTools.Input(text, null).checked(8000));
        }
    }
}
