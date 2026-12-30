package in.group2.exam.admin;

import in.group2.exam.catalog.Subject;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class QuestionImportServiceSubjectMappingTest {

    private Subject subject(String name) {
        Subject s = new Subject();
        s.setId(UUID.randomUUID());
        s.setName(name);
        return s;
    }

    private Map<String, Subject> index(Subject... subjects) {
        Map<String, Subject> index = new HashMap<>();
        for (Subject s : subjects) {
            index.put("name:" + s.getName().toLowerCase(), s);
        }
        return index;
    }

    @Test
    void resolvesUnsupportedLookingSocialPolicyAndIndianSocietyCodes() {
        Subject society = subject("Indian Society");
        Map<String, Subject> index = index(society, subject("Indian History"), subject("Geography"),
                subject("Current Affairs"), subject("Mental Ability"));

        assertSame(society, QuestionImportService.resolveSubject(index, "SOC"));
        assertSame(society, QuestionImportService.resolveSubject(index, "IS"));
        assertSame(society, QuestionImportService.resolveSubject(index, "Social Policy"));
        assertSame(society, QuestionImportService.resolveSubject(index, "Indian Society"));
        assertSame(society, QuestionImportService.resolveSubject(index, "society"));
    }

    @Test
    void resolvesCommonSectionCodesAndNames() {
        Subject history = subject("Indian History");
        Subject geography = subject("Geography");
        Subject ca = subject("Current Affairs");
        Subject ma = subject("Mental Ability");
        Subject gs = subject("General Studies");
        Map<String, Subject> index = index(history, geography, ca, ma, gs);

        assertSame(history, QuestionImportService.resolveSubject(index, "IH"));
        assertSame(history, QuestionImportService.resolveSubject(index, "History"));
        assertSame(geography, QuestionImportService.resolveSubject(index, "GEO"));
        assertSame(geography, QuestionImportService.resolveSubject(index, "Geography"));
        assertSame(ca, QuestionImportService.resolveSubject(index, "CA"));
        assertSame(ca, QuestionImportService.resolveSubject(index, "Current Affairs"));
        assertSame(ma, QuestionImportService.resolveSubject(index, "MA"));
        assertSame(ma, QuestionImportService.resolveSubject(index, "Reasoning"));
        assertSame(gs, QuestionImportService.resolveSubject(index, "GS"));
        assertSame(gs, QuestionImportService.resolveSubject(index, "Science and Technology"));
        assertSame(gs, QuestionImportService.resolveSubject(index, "Andhra Pradesh"));
    }

    @Test
    void resolvesPolityAndEconomyToConfiguredSubjectOrGeneralStudiesFallback() {
        Subject polity = subject("Indian Polity");
        Subject economy = subject("Indian Economy");
        Subject gs = subject("General Studies");
        Map<String, Subject> index = index(polity, economy, gs);

        assertSame(polity, QuestionImportService.resolveSubject(index, "Polity"));
        assertSame(economy, QuestionImportService.resolveSubject(index, "Economy"));

        Map<String, Subject> gsOnly = index(gs);
        assertSame(gs, QuestionImportService.resolveSubject(gsOnly, "Polity"));
        assertSame(gs, QuestionImportService.resolveSubject(gsOnly, "Economy"));
    }

    @Test
    void returnsNullForBlankOrUnknownSection() {
        Map<String, Subject> index = index(subject("Indian Society"));
        assertNull(QuestionImportService.resolveSubject(index, null));
        assertNull(QuestionImportService.resolveSubject(index, "   "));
        assertNull(QuestionImportService.resolveSubject(index, "ZZZ-UNKNOWN"));
    }
}
