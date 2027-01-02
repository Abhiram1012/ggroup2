package in.group2.exam.admin;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.group2.exam.admin.AdminDtos.*;
import in.group2.exam.auth.UserPrincipal;
import in.group2.exam.catalog.*;
import in.group2.exam.common.ApiException;
import in.group2.exam.common.Enums.Difficulty;
import in.group2.exam.common.Enums.ImportStatus;
import in.group2.exam.common.Enums.QuestionStatus;
import in.group2.exam.common.Hashing;
import in.group2.exam.question.Question;
import in.group2.exam.question.QuestionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.io.StringReader;
import java.math.BigDecimal;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;

import static in.group2.exam.admin.AdminDtos.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class QuestionImportService {
    private final StorageService storageService;
    private final UploadedFileRepository uploadedFileRepository;
    private final QuestionImportBatchRepository batchRepository;
    private final SubjectRepository subjectRepository;
    private final TopicRepository topicRepository;
    private final MockTestRepository mockTestRepository;
    private final CourseRepository courseRepository;
    private final QuestionRepository questionRepository;
    private final AdminContentService adminContentService;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;

    private static final List<String> OPTION_KEYS = List.of("A", "B", "C", "D", "E", "F");
    private static final int MAX_ROWS = 2000;

    // ---------- template ----------

    public byte[] template() {
        String[] headers = {"section", "topic", "subtopic", "difficulty", "question_en", "question_te", "question_image_url",
                "option_a_en", "option_b_en", "option_c_en", "option_d_en", "option_a_te", "option_b_te", "option_c_te", "option_d_te",
                "correct", "explanation_en", "explanation_te", "marks", "negative_marks"};
        String[] sample = {"CA", "National Affairs", "Public Institutions", "EASY",
                "Which institution conducts the APPSC Group 2 examination?", "ఆంధ్రప్రదేశ్ గ్రూప్ 2 పరీక్షను ఏ సంస్థ నిర్వహిస్తుంది?", "https://example.com/images/EXAMPLE-001.png",
                "Andhra Pradesh Public Service Commission", "Union Public Service Commission", "Staff Selection Commission", "NITI Aayog",
                "ఆంధ్రప్రదేశ్ పబ్లిక్ సర్వీస్ కమిషన్", "యూనియన్ పబ్లిక్ సర్వీస్ కమిషన్", "స్టాఫ్ సెలక్షన్ కమిషన్", "నీతి ఆయోగ్", "A",
                "APPSC conducts the Andhra Pradesh Group 2 services examination.", "ఆంధ్రప్రదేశ్ గ్రూప్ 2 సేవల పరీక్షను ఏపీపీఎస్సీ నిర్వహిస్తుంది.", "1", "0.33"};
        try (Workbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = wb.createSheet("Questions");
            CellStyle headerStyle = wb.createCellStyle();
            Font font = wb.createFont();
            font.setBold(true);
            headerStyle.setFont(font);
            Row header = sheet.createRow(0);
            for (int i = 0; i < headers.length; i++) {
                Cell cell = header.createCell(i);
                cell.setCellValue(headers[i]);
                cell.setCellStyle(headerStyle);
                sheet.setColumnWidth(i, (i >= 4 && i <= 6) || i == 16 || i == 17 ? 12000 : i >= 7 && i <= 14 ? 6800 : 4500);
            }
            Row row = sheet.createRow(1);
            for (int i = 0; i < sample.length; i++) row.createCell(i).setCellValue(sample[i]);
            Sheet instructions = wb.createSheet("Instructions");
            String[] lines = {
                    "How to use this template",
                    "How to prepare a Group 2 mock paper",
                    "1. Keep the header row unchanged. Use one row for each question.",
                    "2. Enter the English and Telugu question and option text in the matching columns.",
                    "3. Section codes: IH = Indian History, GEO = Geography, SOC = Indian Society, CA = Current Affairs, MA = Mental Ability.",
                    "4. Enter the correct answer as A, B, C or D. Difficulty can be EASY, MEDIUM or HARD.",
                    "5. Topic and subtopic are used to categorize questions. Section maps each row to the right subject.",
                    "6. Delete the sample row before uploading. Up to 2,000 questions can be previewed in one upload.",
                    "7. The preview checks every row. Nothing is saved until an admin commits the batch.",
                    "8. Choose a mock test before upload to assign its English questions. Telugu text is linked to each English question.",
                    "9. question_image_url is optional. Paste an image URL from Admin > Question Images, or leave it empty for text-only questions.",
                    "10. Question IDs are created automatically on import. Do not add a question_id column.",
                    "11. CSV and JSON files with the same column names are accepted too."
            };
            for (int i = 0; i < lines.length; i++) instructions.createRow(i).createCell(0).setCellValue(lines[i]);
            instructions.setColumnWidth(0, 22000);
            wb.write(out);
            return out.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException("Could not build the Excel template", ex);
        }
    }

    public byte[] templateJson() {
        Map<String, Object> sample = new LinkedHashMap<>();
        sample.put("section", "CA");
        sample.put("topic", "National Affairs");
        sample.put("subtopic", "Public Institutions");
        sample.put("difficulty", "EASY");
        sample.put("question_en", "Which institution conducts the APPSC Group 2 examination?");
        sample.put("question_te", "ఆంధ్రప్రదేశ్ గ్రూప్ 2 పరీక్షను ఏ సంస్థ నిర్వహిస్తుంది?");
        sample.put("question_image_url", "https://example.com/images/EXAMPLE-001.png");
        sample.put("option_a_en", "Andhra Pradesh Public Service Commission");
        sample.put("option_b_en", "Union Public Service Commission");
        sample.put("option_c_en", "Staff Selection Commission");
        sample.put("option_d_en", "NITI Aayog");
        sample.put("option_a_te", "ఆంధ్రప్రదేశ్ పబ్లిక్ సర్వీస్ కమిషన్");
        sample.put("option_b_te", "యూనియన్ పబ్లిక్ సర్వీస్ కమిషన్");
        sample.put("option_c_te", "స్టాఫ్ సెలక్షన్ కమిషన్");
        sample.put("option_d_te", "నీతి ఆయోగ్");
        sample.put("correct", "A");
        sample.put("marks", 1);
        sample.put("negativeMarks", 0.33);
        sample.put("explanation_en", "APPSC conducts the Andhra Pradesh Group 2 services examination.");
        sample.put("explanation_te", "ఆంధ్రప్రదేశ్ గ్రూప్ 2 సేవల పరీక్షను ఏపీపీఎస్సీ నిర్వహిస్తుంది.");
        try {
            return objectMapper.writerWithDefaultPrettyPrinter().writeValueAsBytes(List.of(sample));
        } catch (Exception ex) {
            throw new IllegalStateException("Could not build the JSON template", ex);
        }
    }

    // ---------- parsing ----------

    private static String normHeader(String header) {
        return header == null ? "" : header.toLowerCase(Locale.ROOT).replace("\uFEFF", "").replaceAll("[^a-z0-9]", "");
    }

    private static String canonicalHeader(String normalized) {
        return switch (normalized) {
            case "language", "lang" -> "language";
            case "question", "questiontext" -> "questionText";
            case "questionen" -> "questionEn";
            case "questionte" -> "questionTe";
            case "questionimageurl", "questionimage" -> "questionImageUrl";
            case "optiona", "a" -> "optionA";
            case "optionb", "b" -> "optionB";
            case "optionc", "c" -> "optionC";
            case "optiond", "d" -> "optionD";
            case "optione", "e" -> "optionE";
            case "optionf", "f" -> "optionF";
            case "optionaen" -> "optionAEn";
            case "optionben" -> "optionBEn";
            case "optioncen" -> "optionCEn";
            case "optionden" -> "optionDEn";
            case "optioneen" -> "optionEEn";
            case "optionfen" -> "optionFEn";
            case "optionate" -> "optionATe";
            case "optionbte" -> "optionBTe";
            case "optioncte" -> "optionCTe";
            case "optiondte" -> "optionDTe";
            case "optionete" -> "optionETe";
            case "optionfte" -> "optionFTe";
            case "correctoption", "correctanswer", "answer", "correct" -> "correctOption";
            case "difficulty", "level" -> "difficulty";
            case "marks", "markscorrect", "mark" -> "marks";
            case "negativemarks", "negative", "negativemark" -> "negativeMarks";
            case "explanation", "solution" -> "explanation";
            case "explanationen" -> "explanationEn";
            case "explanationte" -> "explanationTe";
            case "sourceref", "source", "reference", "sourcereference" -> "sourceRef";
            case "topic", "topicname" -> "topic";
            case "subtopic", "topicdetail" -> "subtopic";
            case "section", "sectioncode", "subjectcode", "subject", "subjectname" -> "section";
            case "questionno", "questionnumber" -> "sourceRef";
            case "exam" -> "exam";
            default -> null;
        };
    }

    private static final Set<String> REQUIRED_HEADERS = Set.of("questionText", "optionA", "optionB", "optionC", "optionD", "correctOption");

    private List<Map<String, String>> parseFile(String fileName, byte[] bytes) {
        String lower = fileName.toLowerCase();
        try {
            if (lower.endsWith(".xlsx")) return parseExcel(bytes);
            if (lower.endsWith(".csv")) return parseCsv(bytes);
            if (lower.endsWith(".json")) return parseJson(bytes);
            throw ApiException.badRequest("UNSUPPORTED_FILE", "Upload an .xlsx, .csv or .json file. Use the PDF option for question papers.");
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("Import parse failed for {}: {}", fileName, ex.getMessage());
            throw ApiException.badRequest("INVALID_FILE", "The file could not be read. Check that it matches the downloadable template.");
        }
    }

    private List<Map<String, String>> parseExcel(byte[] bytes) throws Exception {
        List<Map<String, String>> rows = new ArrayList<>();
        DataFormatter formatter = new DataFormatter();
        try (Workbook wb = WorkbookFactory.create(new java.io.ByteArrayInputStream(bytes))) {
            Sheet sheet = null;
            Row headerRow = null;
            Map<Integer, String> columns = null;
            Set<String> found = Set.of();
            for (Sheet candidate : wb) {
                for (int rowIndex = candidate.getFirstRowNum(); rowIndex <= Math.min(candidate.getLastRowNum(), candidate.getFirstRowNum() + 12); rowIndex++) {
                    Row candidateHeader = candidate.getRow(rowIndex);
                    if (candidateHeader == null) continue;
                    Map<Integer, String> candidateColumns = new LinkedHashMap<>();
                    Set<String> candidateFound = new HashSet<>();
                    for (Cell cell : candidateHeader) {
                        String canonical = canonicalHeader(normHeader(formatter.formatCellValue(cell)));
                        if (canonical != null && !candidateColumns.containsValue(canonical)) {
                            candidateColumns.put(cell.getColumnIndex(), canonical);
                            candidateFound.add(canonical);
                        }
                    }
                    if (candidateFound.contains("questionText") || candidateFound.contains("questionEn")) {
                        sheet = candidate;
                        headerRow = candidateHeader;
                        columns = candidateColumns;
                        found = candidateFound;
                        break;
                    }
                }
                if (sheet != null) break;
            }
            if (sheet == null || headerRow == null || columns == null) {
                throw ApiException.badRequest("INVALID_TEMPLATE", "No question sheet was found. Add a Questions sheet with the supported column headers.");
            }
            ensureHeaders(found);
            if (sheet.getLastRowNum() > MAX_ROWS) throw ApiException.badRequest("TOO_MANY_ROWS", "A single upload can contain at most " + MAX_ROWS + " questions. Split the file into smaller batches.");
            for (int r = headerRow.getRowNum() + 1; r <= sheet.getLastRowNum(); r++) {
                Row row = sheet.getRow(r);
                if (row == null) continue;
                Map<String, String> data = new LinkedHashMap<>();
                boolean any = false;
                for (Map.Entry<Integer, String> col : columns.entrySet()) {
                    String value = formatter.formatCellValue(row.getCell(col.getKey())).trim();
                    if (!value.isEmpty()) any = true;
                    data.put(col.getValue(), value);
                }
                if (any) {
                    data.put("rowNumber", String.valueOf(r + 1));
                    rows.add(normalizeImportRow(data));
                }
            }
        }
        if (rows.isEmpty()) throw ApiException.badRequest("EMPTY_FILE", "No question rows were found in the file.");
        return rows.stream().map(QuestionImportService::normalizeImportRow).toList();
    }

    private List<Map<String, String>> parseCsv(byte[] bytes) throws Exception {
        String text = new String(bytes, StandardCharsets.UTF_8);
        if (text.startsWith("\uFEFF")) text = text.substring(1);
        List<Map<String, String>> rows = new ArrayList<>();
        CSVFormat format = CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true).setIgnoreHeaderCase(true).setTrim(true).build();
        try (CSVParser parser = CSVParser.parse(new StringReader(text), format)) {
            Set<String> found = new HashSet<>();
            Map<String, String> headerMap = new LinkedHashMap<>();
            for (String header : parser.getHeaderMap().keySet()) {
                String canonical = canonicalHeader(normHeader(header));
                if (canonical != null && !headerMap.containsValue(canonical)) {
                    headerMap.put(header, canonical);
                    found.add(canonical);
                }
            }
            ensureHeaders(found);
            for (CSVRecord record : parser) {
                if (rows.size() >= MAX_ROWS) throw ApiException.badRequest("TOO_MANY_ROWS", "A single upload can contain at most " + MAX_ROWS + " questions. Split the file into smaller batches.");
                Map<String, String> data = new LinkedHashMap<>();
                boolean any = false;
                for (Map.Entry<String, String> e : headerMap.entrySet()) {
                    String value = record.isSet(e.getKey()) ? record.get(e.getKey()).trim() : "";
                    if (!value.isEmpty()) any = true;
                    data.put(e.getValue(), value);
                }
                if (any) {
                    data.put("rowNumber", String.valueOf(rows.size() + 2));
                    rows.add(normalizeImportRow(data));
                }
            }
        }
        if (rows.isEmpty()) throw ApiException.badRequest("EMPTY_FILE", "No question rows were found in the file.");
        return rows.stream().map(QuestionImportService::normalizeImportRow).toList();
    }

    private List<Map<String, String>> parseJson(byte[] bytes) throws Exception {
        if (bytes.length >= 3 && (bytes[0] & 0xFF) == 0xEF && (bytes[1] & 0xFF) == 0xBB && (bytes[2] & 0xFF) == 0xBF) {
            bytes = Arrays.copyOfRange(bytes, 3, bytes.length);
        }
        JsonNode root = objectMapper.readTree(bytes);
        if (root == null || root.isNull() || root.isMissingNode()) throw ApiException.badRequest("EMPTY_FILE", "The JSON file is empty.");
        JsonNode list = root;
        if (root.isObject()) {
            list = null;
            for (String key : List.of("questions", "items", "data", "questionPaper")) {
                if (root.has(key) && root.get(key).isArray()) { list = root.get(key); break; }
            }
            if (list == null) throw ApiException.badRequest("INVALID_TEMPLATE", "JSON must be a list of questions, or an object with a \"questions\" list.");
        }
        if (!list.isArray()) throw ApiException.badRequest("INVALID_TEMPLATE", "JSON must be a list of question objects. Download the JSON template for the format.");
        if (list.size() > MAX_ROWS) throw ApiException.badRequest("TOO_MANY_ROWS", "A single upload can contain at most " + MAX_ROWS + " questions. Split the file into smaller batches.");
        List<Map<String, String>> rows = new ArrayList<>();
        Set<String> found = new HashSet<>();
        int index = 0;
        for (JsonNode node : list) {
            index++;
            if (!node.isObject()) throw ApiException.badRequest("INVALID_TEMPLATE", "Question " + index + " is not a JSON object.");
            Map<String, String> data = new LinkedHashMap<>();
            String flaggedCorrect = "";
            java.util.Iterator<Map.Entry<String, JsonNode>> fields = node.fields();
            while (fields.hasNext()) {
                Map.Entry<String, JsonNode> e = fields.next();
                String canonical = canonicalHeader(normHeader(e.getKey()));
                JsonNode v = e.getValue();
                if (canonical == null || v == null || v.isNull()) continue;
                if (v.isObject() || v.isArray()) continue;
                String text = v.asText("").trim();
                if ("correctOption".equals(canonical) && v.isNumber()) {
                    int n = v.asInt();
                    text = n >= 1 && n <= OPTION_KEYS.size() ? OPTION_KEYS.get(n - 1) : text;
                }
                data.put(canonical, text);
            }
            JsonNode optionsNode = node.has("options") ? node.get("options") : node.has("choices") ? node.get("choices") : null;
            if (optionsNode != null && optionsNode.isObject()) {
                java.util.Iterator<Map.Entry<String, JsonNode>> of = optionsNode.fields();
                while (of.hasNext()) {
                    Map.Entry<String, JsonNode> e = of.next();
                    String canonical = canonicalHeader(normHeader(e.getKey()));
                    if (canonical == null || !canonical.startsWith("option")) continue;
                    JsonNode v = e.getValue();
                    if (v == null || v.isNull()) continue;
                    if (v.isObject()) {
                        if (v.hasNonNull("text")) data.put(canonical, v.get("text").asText("").trim());
                        else if (v.hasNonNull("value")) data.put(canonical, v.get("value").asText("").trim());
                        if (v.has("correct") && v.get("correct").asBoolean(false)) flaggedCorrect = canonical.substring("option".length()).toUpperCase(Locale.ROOT);
                    } else if (v.isValueNode()) {
                        data.put(canonical, v.asText("").trim());
                    }
                }
            } else if (optionsNode != null && optionsNode.isArray()) {
                int i = 0;
                for (JsonNode v : optionsNode) {
                    if (i >= OPTION_KEYS.size()) break;
                    String key = OPTION_KEYS.get(i);
                    if (v != null && v.isObject()) {
                        String customKey = v.hasNonNull("key") ? v.get("key").asText("").trim().toUpperCase(Locale.ROOT) : key;
                        if (!OPTION_KEYS.contains(customKey)) customKey = key;
                        JsonNode textNode = v.hasNonNull("text") ? v.get("text") : v.get("value");
                        if (textNode != null && textNode.isValueNode()) data.put("option" + customKey, textNode.asText("").trim());
                        if (v.has("correct") && v.get("correct").asBoolean(false)) flaggedCorrect = customKey;
                        if (v.has("isCorrect") && v.get("isCorrect").asBoolean(false)) flaggedCorrect = customKey;
                    } else if (v != null && v.isValueNode()) {
                        data.put("option" + key, v.asText("").trim());
                    }
                    i++;
                }
            }
            String correct = data.getOrDefault("correctOption", "").trim();
            if (correct.isEmpty() && !flaggedCorrect.isEmpty()) correct = flaggedCorrect;
            if (correct.length() > 6 && correct.toLowerCase(Locale.ROOT).startsWith("option")) correct = correct.substring(6).trim();
            if (correct.endsWith(".")) correct = correct.substring(0, correct.length() - 1).trim();
            if (!correct.isEmpty()) data.put("correctOption", correct.toUpperCase(Locale.ROOT));
            boolean any = data.values().stream().anyMatch(v -> !v.isEmpty());
            if (!any) continue;
            data.put("rowNumber", String.valueOf(index));
            rows.add(data);
            found.addAll(data.keySet());
        }
        if (rows.isEmpty()) throw ApiException.badRequest("EMPTY_FILE", "No question rows were found in the file.");
        ensureHeaders(found);
        return rows.stream().map(QuestionImportService::normalizeImportRow).toList();
    }

    private void ensureHeaders(Set<String> found) {
        if (found.contains("questionEn")) {
            List<String> missing = new ArrayList<>();
            for (String required : List.of("questionEn", "questionTe", "optionAEn", "optionBEn", "optionCEn", "optionDEn",
                    "optionATe", "optionBTe", "optionCTe", "optionDTe", "correctOption")) {
                if (!found.contains(required)) missing.add(required);
            }
            if (!missing.isEmpty()) throw ApiException.badRequest("INVALID_TEMPLATE", "Bilingual paper is missing columns: " + String.join(", ", missing) + ".");
            return;
        }
        List<String> missing = REQUIRED_HEADERS.stream().filter(h -> !found.contains(h)).sorted().toList();
        if (!missing.isEmpty()) {
            throw ApiException.badRequest("INVALID_TEMPLATE", "Missing required columns: " + String.join(", ", missing) + ". Download the template and keep its header names.");
        }
    }

    private static Map<String, String> normalizeImportRow(Map<String, String> source) {
        if (!source.containsKey("questionEn")) return source;
        Map<String, String> row = new LinkedHashMap<>(source);
        row.put("language", "en");
        row.put("questionText", source.getOrDefault("questionEn", ""));
        row.put("translatedQuestionText", source.getOrDefault("questionTe", ""));
        row.put("explanation", source.getOrDefault("explanationEn", ""));
        row.put("translatedExplanation", source.getOrDefault("explanationTe", ""));
        row.put("marks", source.getOrDefault("marks", "1").isBlank() ? "1" : source.get("marks"));
        row.put("negativeMarks", source.getOrDefault("negativeMarks", "0.33").isBlank() ? "0.33" : source.get("negativeMarks"));
        if (source.containsKey("subtopic") && !source.get("subtopic").isBlank()) row.put("topic", source.get("subtopic"));
        // Question IDs are generated automatically on commit. Any question_id in old files is ignored.
        for (String key : OPTION_KEYS) {
            row.put("option" + key, source.getOrDefault("option" + key + "En", ""));
            row.put("translatedOption" + key, source.getOrDefault("option" + key + "Te", ""));
        }
        row.put("correctOption", source.getOrDefault("correctOption", ""));
        return row;
    }

    // ---------- validation ----------

    private static String val(Map<String, Object> row, String key) {
        Object v = row.get(key);
        return v == null ? "" : String.valueOf(v).trim();
    }

    private static String normalize(String text) {
        return text == null ? "" : text.toLowerCase(Locale.ROOT).trim().replaceAll("\\s+", " ");
    }

    private static String compactKey(String value) {
        return value == null ? "" : value.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }

    /** Maps common APPSC section codes, subject names and aliases to a subject configured for the course. */
    static Subject resolveSubject(Map<String, Subject> subjectsByKey, String sectionValue) {
        String raw = sectionValue == null ? "" : sectionValue.trim();
        if (raw.isEmpty()) return null;
        String nameKey = raw.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").trim();
        Subject direct = subjectsByKey.get("name:" + nameKey);
        if (direct != null) return direct;
        String code = compactKey(raw);
        Subject byCode = subjectsByKey.get("code:" + code);
        if (byCode != null) return byCode;
        String alias = switch (code) {
            case "ih", "history", "indianhistory", "ancienthistory", "medievalhistory", "modernhistory" -> "indian history";
            case "geo", "geog", "geography", "indiangeography", "apgeography" -> "geography";
            case "soc", "is", "society", "indiansociety", "socialpolicy", "socialissues", "social" -> "indian society";
            case "ca", "currentaffairs", "currentaffair", "currentevents", "nationalaffairs" -> "current affairs";
            case "ma", "mentalability", "reasoning", "mentalaptitude", "aptitude" -> "mental ability";
            case "gs", "generalstudies", "generalscience", "science", "scienceandtechnology", "environment", "environmentandecology", "ap", "andhrapradesh", "appsc" -> "general studies";
            case "polity", "indianpolity", "constitution" -> "indian polity";
            case "economy", "indianeconomy", "economics" -> "indian economy";
            default -> null;
        };
        if (alias == null) return null;
        Subject resolved = subjectsByKey.get("name:" + alias);
        if (resolved != null) return resolved;
        // Polity, economy and Andhra Pradesh topics belong to General Studies when that is the configured subject.
        return subjectsByKey.get("name:general studies");
    }

    private Map<String, Subject> subjectIndex(UUID courseId) {
        Map<String, Subject> index = new HashMap<>();
        for (Subject s : subjectRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(courseId)) {
            index.put("name:" + s.getName().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").trim(), s);
            String[] words = s.getName().trim().split("\\s+");
            StringBuilder initials = new StringBuilder();
            for (String w : words) if (!w.isBlank()) initials.append(w.charAt(0));
            index.putIfAbsent("code:" + initials.toString().toLowerCase(Locale.ROOT), s);
            index.putIfAbsent("code:" + compactKey(s.getName()), s);
        }
        return index;
    }

    private static void applySectionSubject(Map<String, Object> row, Map<String, Subject> subjectIndex) {
        String current = val(row, "subjectId");
        if (!current.isBlank()) return;
        Subject resolved = resolveSubject(subjectIndex, val(row, "section"));
        if (resolved != null) row.put("subjectId", resolved.getId().toString());
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> validateRow(Map<String, Object> raw, Set<String> hashesInBatch, Set<UUID> allowedSubjectIds) {
        Map<String, String> r = new LinkedHashMap<>();
        for (String key : List.of("language", "questionText", "questionImageUrl", "optionA", "optionB", "optionC", "optionD", "optionE", "optionF",
                "correctOption", "difficulty", "marks", "negativeMarks", "explanation", "sourceRef", "topic", "translatedQuestionText", "translatedExplanation")) {
            r.put(key, val(raw, key));
        }
        for (String key : OPTION_KEYS) r.put("translatedOption" + key, val(raw, "translatedOption" + key));
        String rowNumber = val(raw, "rowNumber").isEmpty() ? "?" : val(raw, "rowNumber");
        List<String> errors = new ArrayList<>();
        String rowSubjectId = val(raw, "subjectId");
        if (rowSubjectId.isBlank()) {
            String section = val(raw, "section");
            errors.add(section.isBlank()
                    ? "Select a subject (or add a supported section code) so this question can be categorized."
                    : "Section code '" + section + "' is not supported for this course. Select the subject manually for this row.");
        } else if (allowedSubjectIds != null && !allowedSubjectIds.isEmpty()) {
            try {
                if (!allowedSubjectIds.contains(UUID.fromString(rowSubjectId))) errors.add("The selected subject does not belong to this course. Choose a subject from this course.");
            } catch (IllegalArgumentException ex) {
                errors.add("The selected subject is not valid. Choose a subject from this course.");
            }
        }
        String language = r.get("language").toLowerCase(Locale.ROOT);
        if (language.isEmpty()) language = "en";
        if (!List.of("en", "te").contains(language)) errors.add("Language must be en or te.");
        String questionText = r.get("questionText");
        if (questionText.isBlank()) errors.add("Question text is required.");
        if (questionText.length() > 6000) errors.add("Question text is longer than 6000 characters.");
        Map<String, String> options = new LinkedHashMap<>();
        for (String key : OPTION_KEYS) {
            String text = r.get("option" + key);
            if (!text.isBlank()) {
                options.put(key, text);
                if (text.length() > 2000) errors.add("Option " + key + " is longer than 2000 characters.");
            }
        }
        if (options.size() < 4) errors.add("At least four options (A-D) are required.");
        boolean hasTranslation = !r.get("translatedQuestionText").isBlank();
        if (hasTranslation) {
            int translatedOptionCount = 0;
            for (String key : OPTION_KEYS) if (!r.get("translatedOption" + key).isBlank()) translatedOptionCount++;
            if (translatedOptionCount < 4) errors.add("The Telugu version needs at least four options (A-D).");
        } else if (OPTION_KEYS.stream().anyMatch(key -> !r.get("translatedOption" + key).isBlank())) {
            errors.add("Add the Telugu question text when Telugu options are provided.");
        }
        String correct = r.get("correctOption").toUpperCase(Locale.ROOT);
        if (correct.isEmpty()) errors.add("Correct option is required.");
        else if (!options.containsKey(correct)) errors.add("Correct option " + correct + " does not match a filled option.");
        String difficulty = r.get("difficulty").toUpperCase(Locale.ROOT);
        if (difficulty.isEmpty()) difficulty = "MEDIUM";
        if (!List.of("EASY", "MEDIUM", "HARD").contains(difficulty)) errors.add("Difficulty must be EASY, MEDIUM or HARD.");
        String marks = r.get("marks").isEmpty() ? "1" : r.get("marks");
        String negativeMarks = r.get("negativeMarks").isEmpty() ? "0" : r.get("negativeMarks");
        try {
            BigDecimal m = new BigDecimal(marks);
            if (m.compareTo(BigDecimal.ZERO) < 0 || m.compareTo(new BigDecimal("100")) > 0) errors.add("Marks must be between 0 and 100.");
        } catch (NumberFormatException ex) {
            errors.add("Marks must be a number.");
        }
        try {
            BigDecimal n = new BigDecimal(negativeMarks);
            if (n.compareTo(BigDecimal.ZERO) < 0 || n.compareTo(new BigDecimal("100")) > 0) errors.add("Negative marks must be between 0 and 100.");
        } catch (NumberFormatException ex) {
            errors.add("Negative marks must be a number.");
        }
        if (r.get("topic").length() > 160) errors.add("Topic name is longer than 160 characters.");
        String imageUrl = r.get("questionImageUrl");
        if (!imageUrl.isBlank()) {
            if (imageUrl.length() > 1000) errors.add("Question image URL is too long.");
            else if (!isValidImageUrl(imageUrl)) errors.add("Question image URL is not valid. Use a full URL starting with http:// or https://, or an uploaded /api/public/questions/image/ URL.");
        }

        String hash = "";
        if (errors.isEmpty()) {
            StringBuilder sb = new StringBuilder(language).append('|').append(normalize(questionText));
            for (String key : OPTION_KEYS) {
                if (options.containsKey(key)) sb.append('|').append(key).append(':').append(normalize(options.get(key))).append(':').append(key.equals(correct) ? '1' : '0');
            }
            hash = Hashing.sha256(sb.toString());
        }
        // Identical questions that already exist in the bank are reused at commit time. Only repeat rows in the same file are blocked.
        boolean duplicate = !hash.isEmpty() && hashesInBatch.contains(hash);
        if (duplicate) errors.add("Duplicate question: this question appears more than once in this file.");
        if (!hash.isEmpty()) hashesInBatch.add(hash);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("rowNumber", rowNumber);
        out.put("language", language);
        out.put("questionText", questionText);
        out.put("translatedQuestionText", r.get("translatedQuestionText"));
        out.put("questionImageUrl", r.get("questionImageUrl"));
        out.put("optionA", r.get("optionA"));
        out.put("optionB", r.get("optionB"));
        out.put("optionC", r.get("optionC"));
        out.put("optionD", r.get("optionD"));
        out.put("optionE", r.get("optionE"));
        out.put("optionF", r.get("optionF"));
        for (String key : OPTION_KEYS) out.put("translatedOption" + key, r.get("translatedOption" + key));
        out.put("correctOption", correct);
        out.put("difficulty", difficulty);
        out.put("marks", marks);
        out.put("negativeMarks", negativeMarks);
        out.put("explanation", r.get("explanation"));
        out.put("translatedExplanation", r.get("translatedExplanation"));
        out.put("sourceRef", r.get("sourceRef"));
        out.put("topic", r.get("topic"));
        out.put("section", val(raw, "section"));
        out.put("subjectId", rowSubjectId);
        out.put("valid", errors.isEmpty());
        out.put("duplicate", duplicate);
        out.put("errors", new ArrayList<>(errors));
        out.put("contentHash", hash);
        return out;
    }

    private static boolean isValidImageUrl(String value) {
        String v = value == null ? "" : value.trim();
        if (v.isEmpty()) return true;
        if (v.startsWith("/api/public/questions/image/")) return v.length() > "/api/public/questions/image/".length();
        try {
            URI uri = new URI(v);
            String scheme = uri.getScheme();
            return ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme))
                    && uri.getHost() != null && !uri.getHost().isBlank();
        } catch (Exception ex) {
            return false;
        }
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> validateAll(List<Map<String, Object>> rows, Set<UUID> allowedSubjectIds) {
        List<Map<String, Object>> validated = new ArrayList<>();
        Set<String> hashes = new HashSet<>();
        for (Map<String, Object> row : rows) {
            Map<String, Object> checked = validateRow(row, hashes, allowedSubjectIds);
            checked.put("sourceRef", "");
            validated.add(checked);
        }
        return validated;
    }

    private Set<UUID> courseSubjectIds(UUID courseId) {
        if (courseId == null) return Set.of();
        return subjectRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(courseId).stream()
                .map(Subject::getId).collect(java.util.stream.Collectors.toSet());
    }

    private void applyCounts(QuestionImportBatch batch, List<Map<String, Object>> rows) {
        int valid = 0, errors = 0, duplicates = 0;
        List<Map<String, Object>> report = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            boolean isValid = Boolean.TRUE.equals(row.get("valid"));
            if (isValid) valid++; else errors++;
            if (Boolean.TRUE.equals(row.get("duplicate"))) duplicates++;
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("rowNumber", row.get("rowNumber"));
            entry.put("valid", isValid);
            entry.put("duplicate", Boolean.TRUE.equals(row.get("duplicate")));
            entry.put("errors", row.get("errors"));
            entry.put("status", isValid ? "OK" : (Boolean.TRUE.equals(row.get("duplicate")) ? "DUPLICATE" : "ERROR"));
            report.add(entry);
        }
        batch.setRows(rows);
        batch.setReport(report);
        batch.setTotalRows(rows.size());
        batch.setValidRows(valid);
        batch.setErrorRows(rows.size() - valid);
        batch.setDuplicateRows(duplicates);
    }

    private ImportBatchView view(QuestionImportBatch b) {
        List<Map<String, Object>> summary = sectionSummary(b.getMockTestId(), b.getCourseId(), b.getRows());
        boolean sectionValid = summary.stream().allMatch(entry -> "COMPLETE".equals(entry.get("status")) || "COUNTED".equals(entry.get("status")));
        return new ImportBatchView(b.getId(), b.getFileName(), b.getStatus().name(), b.getCourseId(), b.getSubjectId(), b.getTopicId(), b.getMockTestId(),
                b.getTotalRows(), b.getValidRows(), b.getErrorRows(), b.getDuplicateRows(), b.getRows(), b.getReport(), summary, sectionValid, b.getCreatedAt(), b.getCommittedAt());
    }

    /**
     * Category-wise summary of the uploaded questions. It always shows how the loaded questions are categorized.
     * When the selected mock test has section targets, each category is also checked against its required count.
     */
    private List<Map<String, Object>> sectionSummary(UUID mockTestId, UUID courseId, List<Map<String, Object>> rows) {
        if (courseId == null || rows == null || rows.isEmpty()) return List.of();
        MockTest test = mockTestId == null ? null : mockTestRepository.findByIdAndDeletedAtIsNull(mockTestId).orElse(null);
        Map<String, Integer> targets = test == null || test.getSectionTargets() == null ? Map.of() : test.getSectionTargets();
        boolean allocationEnabled = !targets.isEmpty();
        Map<String, Integer> uploaded = new LinkedHashMap<>();
        for (Map<String, Object> row : rows) {
            String subjectId = val(row, "subjectId");
            if (subjectId.isBlank()) continue;
            uploaded.merge(subjectId, 1, Integer::sum);
        }
        List<Subject> subjects = subjectRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(courseId);
        Map<String, String> names = new LinkedHashMap<>();
        for (Subject s : subjects) names.put(s.getId().toString(), s.getName());
        LinkedHashSet<String> ordered = new LinkedHashSet<>();
        for (Subject s : subjects) {
            String id = s.getId().toString();
            if (targets.getOrDefault(id, 0) > 0 || uploaded.getOrDefault(id, 0) > 0) ordered.add(id);
        }
        for (String id : targets.keySet()) ordered.add(id);
        for (String id : uploaded.keySet()) ordered.add(id);
        List<Map<String, Object>> summary = new ArrayList<>();
        for (String id : ordered) {
            int required = targets.getOrDefault(id, 0);
            int have = uploaded.getOrDefault(id, 0);
            String status;
            if (!allocationEnabled) status = "COUNTED";
            else status = have == required ? "COMPLETE" : (have < required ? "INSUFFICIENT" : "EXCESS");
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("subjectId", id);
            entry.put("name", names.getOrDefault(id, "Subject"));
            entry.put("required", allocationEnabled ? required : null);
            entry.put("uploaded", have);
            entry.put("difference", allocationEnabled ? have - required : 0);
            entry.put("status", status);
            summary.add(entry);
        }
        return summary;
    }

    // ---------- public service methods ----------

    @Transactional
    public ImportBatchView preview(UserPrincipal actor, org.springframework.web.multipart.MultipartFile file, UUID courseId, UUID subjectId, UUID topicId, UUID mockTestId) {
        if (file == null || file.isEmpty()) throw ApiException.badRequest("EMPTY_FILE", "Choose an .xlsx, .csv or .json file to upload.");
        if (file.getSize() > 20L * 1024 * 1024) throw ApiException.badRequest("FILE_TOO_LARGE", "The file is larger than the 20 MB limit.");
        String name = file.getOriginalFilename() == null ? "upload" : file.getOriginalFilename();
        String lower = name.toLowerCase(Locale.ROOT);
        if (!lower.endsWith(".xlsx") && !lower.endsWith(".csv") && !lower.endsWith(".json")) throw ApiException.badRequest("UNSUPPORTED_FILE", "Upload an .xlsx, .csv or .json file. Use the PDF option for question papers.");
        Course course = courseRepository.findById(courseId).filter(c -> c.getDeletedAt() == null)
                .orElseThrow(() -> ApiException.badRequest("COURSE_NOT_FOUND", "Select a valid course."));
        Subject subject = subjectId == null ? null : subjectRepository.findByIdAndDeletedAtIsNull(subjectId)
                .orElseThrow(() -> ApiException.badRequest("SUBJECT_NOT_FOUND", "Select a valid subject."));
        if (subject != null && !subject.getCourseId().equals(course.getId())) throw ApiException.badRequest("SUBJECT_COURSE_MISMATCH", "The selected subject belongs to another course.");
        if (topicId != null) {
            Topic topic = topicRepository.findByIdAndDeletedAtIsNull(topicId).orElseThrow(() -> ApiException.badRequest("TOPIC_NOT_FOUND", "Selected topic was not found."));
            if (subject == null || !topic.getSubjectId().equals(subject.getId())) throw ApiException.badRequest("TOPIC_MISMATCH", "Choose a subject that matches the selected topic.");
        }
        if (mockTestId != null) {
            MockTest test = mockTestRepository.findByIdAndDeletedAtIsNull(mockTestId).orElseThrow(() -> ApiException.badRequest("TEST_NOT_FOUND", "Selected mock test was not found."));
            if (!test.getCourseId().equals(course.getId())) throw ApiException.badRequest("TEST_COURSE_MISMATCH", "The selected mock test belongs to another course.");
        }
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (Exception ex) {
            throw ApiException.badRequest("INVALID_FILE", "The file could not be read.");
        }
        List<Map<String, String>> parsed = parseFile(name, bytes);
        UploadedFile stored = storageService.store(actor.getId(), "QUESTION_IMPORT", name, file.getContentType(), bytes);

        Map<String, Subject> subjects = subjectIndex(courseId);
        Set<UUID> allowedSubjectIds = courseSubjectIds(courseId);
        List<Map<String, Object>> rawRows = new ArrayList<>();
        for (Map<String, String> parsedRow : parsed) {
            Map<String, Object> row = new LinkedHashMap<>(parsedRow);
            Subject rowSubject = subject != null ? subject : resolveSubject(subjects, parsedRow.get("section"));
            row.put("subjectId", rowSubject == null ? "" : rowSubject.getId().toString());
            rawRows.add(row);
        }
        List<Map<String, Object>> validated = validateAll(rawRows, allowedSubjectIds);
        QuestionImportBatch batch = new QuestionImportBatch();
        batch.setUserId(actor.getId());
        batch.setCourseId(courseId);
        batch.setSubjectId(subjectId);
        batch.setTopicId(topicId);
        batch.setMockTestId(mockTestId);
        batch.setUploadedFileId(stored.getId());
        batch.setFileName(name.length() > 250 ? name.substring(0, 250) : name);
        batch.setStatus(ImportStatus.PREVIEW);
        batch.setCreatedAt(Instant.now());
        applyCounts(batch, validated);
        batchRepository.save(batch);
        auditService.log(actor.getId(), actor.getEmail(), "IMPORT_PREVIEW", "QUESTION_IMPORT_BATCH", batch.getId().toString(),
                Map.of("fileName", batch.getFileName(), "totalRows", batch.getTotalRows(), "validRows", batch.getValidRows(), "errorRows", batch.getErrorRows(), "duplicateRows", batch.getDuplicateRows()));
        return view(batch);
    }

    @Transactional
    public ImportBatchView updatePreview(UserPrincipal actor, UUID batchId, List<Map<String, Object>> rows) {
        QuestionImportBatch batch = batchRepository.findById(batchId).orElseThrow(() -> ApiException.notFound("IMPORT_NOT_FOUND", "Import batch not found."));
        if (batch.getStatus() != ImportStatus.PREVIEW) throw ApiException.conflict("IMPORT_ALREADY_CLOSED", "This import batch is no longer editable.");
        if (rows == null || rows.isEmpty()) throw ApiException.badRequest("EMPTY_FILE", "The batch has no rows.");
        if (rows.size() > MAX_ROWS) throw ApiException.badRequest("TOO_MANY_ROWS", "A single batch can contain at most " + MAX_ROWS + " questions.");
        // Keep only known fields, preserve row numbers and resolve newly chosen section codes.
        Map<String, Subject> subjects = subjectIndex(batch.getCourseId());
        List<Map<String, Object>> cleaned = new ArrayList<>();
        int index = 2;
        for (Map<String, Object> row : rows) {
            Map<String, Object> copy = new LinkedHashMap<>(row);
            if (val(copy, "rowNumber").isEmpty()) copy.put("rowNumber", String.valueOf(index));
            applySectionSubject(copy, subjects);
            index++;
            cleaned.add(copy);
        }
        List<Map<String, Object>> validated = validateAll(cleaned, courseSubjectIds(batch.getCourseId()));
        applyCounts(batch, validated);
        batchRepository.save(batch);
        auditService.log(actor.getId(), actor.getEmail(), "IMPORT_EDIT", "QUESTION_IMPORT_BATCH", batchId.toString(),
                Map.of("validRows", batch.getValidRows(), "errorRows", batch.getErrorRows()));
        return view(batch);
    }

    @Transactional
    public Map<String, Object> commit(UserPrincipal actor, UUID batchId, ImportCommitRequest request) {
        QuestionImportBatch batch = batchRepository.findById(batchId).orElseThrow(() -> ApiException.notFound("IMPORT_NOT_FOUND", "Import batch not found."));
        if (batch.getStatus() != ImportStatus.PREVIEW) throw ApiException.conflict("IMPORT_ALREADY_CLOSED", "This import batch was already processed.");
        if (request.addToMockTest() && !request.publish()) throw ApiException.badRequest("PUBLISH_REQUIRED", "Approve and publish the questions to add them to a mock test.");
        Map<String, Subject> subjects = subjectIndex(batch.getCourseId());
        List<Map<String, Object>> resolvedRows = new ArrayList<>();
        for (Map<String, Object> row : batch.getRows()) {
            Map<String, Object> copy = new LinkedHashMap<>(row);
            applySectionSubject(copy, subjects);
            resolvedRows.add(copy);
        }
        List<Map<String, Object>> validated = validateAll(resolvedRows, courseSubjectIds(batch.getCourseId()));
        applyCounts(batch, validated);
        if (batch.getErrorRows() > 0) {
            batchRepository.save(batch);
            throw ApiException.badRequest("IMPORT_HAS_ERRORS", batch.getErrorRows() + " row(s) still have errors or duplicates. Fix them before saving the batch.");
        }
        List<Map<String, Object>> summary = sectionSummary(batch.getMockTestId(), batch.getCourseId(), validated);
        List<String> allocationProblems = summary.stream()
                .filter(entry -> !"COMPLETE".equals(entry.get("status")) && !"COUNTED".equals(entry.get("status")))
                .map(entry -> entry.get("name") + " needs " + entry.get("required") + " but the file has " + entry.get("uploaded"))
                .toList();
        if (!allocationProblems.isEmpty()) {
            throw ApiException.badRequest("SECTION_ALLOCATION_MISMATCH", "The uploaded questions do not match the mock test allocation: " + String.join("; ", allocationProblems) + ". Fix the file and upload it again.");
        }
        List<UUID> createdIds = new ArrayList<>();
        List<UUID> primaryQuestionIds = new ArrayList<>();
        int reusedCount = 0;
        Set<String> generatedIds = new HashSet<>();
        Map<String, UUID> topicCache = new HashMap<>();
        Map<UUID, Subject> subjectCache = new HashMap<>();
        for (Map<String, Object> row : validated) {
            UUID rowSubjectId;
            try {
                rowSubjectId = UUID.fromString(val(row, "subjectId"));
            } catch (IllegalArgumentException ex) {
                throw ApiException.badRequest("SUBJECT_NOT_FOUND", "A question row has no valid subject. Recheck its section or selected subject.");
            }
            Subject subject = subjectCache.computeIfAbsent(rowSubjectId, id -> subjectRepository.findByIdAndDeletedAtIsNull(id)
                    .orElseThrow(() -> ApiException.badRequest("SUBJECT_NOT_FOUND", "A subject for this batch no longer exists.")));
            UUID topicId = batch.getTopicId();
            String topicName = val(row, "topic");
            if (!topicName.isBlank()) {
                String topicKey = subject.getId() + ":" + topicName.toLowerCase(Locale.ROOT);
                topicId = topicCache.computeIfAbsent(topicKey, k -> findOrCreateTopic(subject, topicName).getId());
            }
            List<OptionRequest> options = new ArrayList<>();
            String correct = val(row, "correctOption").toUpperCase(Locale.ROOT);
            for (String key : OPTION_KEYS) {
                String text = val(row, "option" + key);
                if (!text.isBlank()) options.add(new OptionRequest(key, text, null, key.equals(correct)));
            }
            UUID questionGroupId;
            String generatedQuestionId;
            String contentHash = val(row, "contentHash");
            // If the same approved question already exists in the bank, reuse it instead of creating a duplicate.
            Question existingEn = contentHash.isBlank() ? null : questionRepository
                    .findFirstByContentHashAndDeletedAtIsNullOrderByCreatedAtAsc(contentHash)
                    .filter(e -> e.getStatus() == QuestionStatus.APPROVED)
                    .orElse(null);
            if (existingEn != null) {
                questionGroupId = existingEn.getQuestionGroupId();
                generatedQuestionId = existingEn.getSourceRef() == null || existingEn.getSourceRef().isBlank()
                        ? generateQuestionId(generatedIds) : existingEn.getSourceRef();
                primaryQuestionIds.add(existingEn.getId());
                reusedCount++;
            } else {
                generatedQuestionId = generateQuestionId(generatedIds);
                QuestionRequest q = new QuestionRequest(subject.getId(), topicId, (UUID) null, val(row, "language"), val(row, "questionText"),
                        val(row, "questionImageUrl").isBlank() ? null : val(row, "questionImageUrl"), Difficulty.valueOf(val(row, "difficulty")),
                        new BigDecimal(val(row, "marks")), new BigDecimal(val(row, "negativeMarks")), generatedQuestionId,
                        val(row, "explanation").isBlank() ? null : val(row, "explanation"),
                        request.publish() ? QuestionStatus.APPROVED : QuestionStatus.DRAFT, options, true);
                QuestionAdminView created = adminContentService.createQuestion(actor, q);
                createdIds.add(created.id());
                primaryQuestionIds.add(created.id());
                questionGroupId = created.questionGroupId();
            }

            String translatedText = val(row, "translatedQuestionText");
            boolean hasTranslation = !translatedText.isBlank() && questionRepository
                    .findByQuestionGroupIdAndDeletedAtIsNull(questionGroupId).stream()
                    .noneMatch(x -> "te".equalsIgnoreCase(x.getLanguage()));
            if (hasTranslation) {
                List<OptionRequest> translatedOptions = new ArrayList<>();
                for (String key : OPTION_KEYS) {
                    String text = val(row, "translatedOption" + key);
                    if (!text.isBlank()) translatedOptions.add(new OptionRequest(key, text, null, key.equals(correct)));
                }
                String finalGeneratedId = generatedQuestionId;
                QuestionRequest translation = new QuestionRequest(subject.getId(), topicId, questionGroupId, "te", translatedText,
                        null, Difficulty.valueOf(val(row, "difficulty")), new BigDecimal(val(row, "marks")), new BigDecimal(val(row, "negativeMarks")),
                        finalGeneratedId,
                        val(row, "translatedExplanation").isBlank() ? null : val(row, "translatedExplanation"),
                        request.publish() ? QuestionStatus.APPROVED : QuestionStatus.DRAFT, translatedOptions, true);
                QuestionAdminView translated = adminContentService.createQuestion(actor, translation);
                createdIds.add(translated.id());
            }
        }
        boolean assigned = false;
        if (request.addToMockTest() && batch.getMockTestId() != null) {
            // The uploaded set is the complete question set for this mock test, so it replaces the old assignment.
            adminContentService.assignQuestions(actor, batch.getMockTestId(), new AssignQuestionsRequest(primaryQuestionIds));
            assigned = true;
        }
        batch.setStatus(ImportStatus.COMMITTED);
        batch.setCommittedAt(Instant.now());
        batchRepository.save(batch);
        auditService.log(actor.getId(), actor.getEmail(), "IMPORT_COMMIT", "QUESTION_IMPORT_BATCH", batchId.toString(),
                Map.of("questionsCreated", createdIds.size(), "questionsReused", reusedCount, "published", request.publish(), "assignedToTest", assigned, "mockTestId", batch.getMockTestId() == null ? "" : batch.getMockTestId().toString()));
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("batch", view(batch));
        result.put("questionsCreated", createdIds.size());
        result.put("questionsReused", reusedCount);
        result.put("questionIds", createdIds);
        result.put("published", request.publish());
        result.put("assignedToMockTest", assigned);
        return result;
    }

    private String generateQuestionId(Set<String> used) {
        for (int attempt = 0; attempt < 30; attempt++) {
            String candidate = "Q-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase(Locale.ROOT);
            if (!used.contains(candidate) && !questionRepository.existsBySourceRefIgnoreCase(candidate)) {
                used.add(candidate);
                return candidate;
            }
        }
        String fallback = "Q-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12).toUpperCase(Locale.ROOT);
        used.add(fallback);
        return fallback;
    }

    private Topic findOrCreateTopic(Subject subject, String name) {
        return topicRepository.findBySubjectIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(subject.getId()).stream()
                .filter(t -> t.getName().equalsIgnoreCase(name)).findFirst()
                .orElseGet(() -> {
                    Topic t = new Topic();
                    t.setSubjectId(subject.getId());
                    t.setName(name);
                    t.setSortOrder(0);
                    t.setCreatedAt(Instant.now());
                    return topicRepository.save(t);
                });
    }

    public List<ImportBatchView> history() {
        return batchRepository.findTop30ByOrderByCreatedAtDesc().stream().map(b -> {
            ImportBatchView v = view(b);
            return new ImportBatchView(v.id(), v.fileName(), v.status(), v.courseId(), v.subjectId(), v.topicId(), v.mockTestId(), v.totalRows(), v.validRows(),
                    v.errorRows(), v.duplicateRows(), List.of(), List.of(), List.of(), true, v.createdAt(), v.committedAt());
        }).toList();
    }

    public ImportBatchView get(UUID id) {
        return view(batchRepository.findById(id).orElseThrow(() -> ApiException.notFound("IMPORT_NOT_FOUND", "Import batch not found.")));
    }

    // ---------- PDF upload ----------

    @Transactional
    public PdfUploadResult uploadPdf(UserPrincipal actor, org.springframework.web.multipart.MultipartFile file) {
        if (file == null || file.isEmpty()) throw ApiException.badRequest("EMPTY_FILE", "Choose a PDF file to upload.");
        if (file.getSize() > 20L * 1024 * 1024) throw ApiException.badRequest("FILE_TOO_LARGE", "The file is larger than the 20 MB limit.");
        String name = file.getOriginalFilename() == null ? "paper.pdf" : file.getOriginalFilename();
        if (!name.toLowerCase(Locale.ROOT).endsWith(".pdf")) throw ApiException.badRequest("UNSUPPORTED_FILE", "Upload a .pdf file.");
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (Exception ex) {
            throw ApiException.badRequest("INVALID_FILE", "The file could not be read.");
        }
        if (bytes.length < 4 || bytes[0] != '%' || bytes[1] != 'P' || bytes[2] != 'D' || bytes[3] != 'F') {
            throw ApiException.badRequest("INVALID_PDF", "This file is not a valid PDF.");
        }
        UploadedFile stored = storageService.store(actor.getId(), "QUESTION_PAPER_PDF", name, "application/pdf", bytes);
        String extracted = "";
        String message;
        try (PDDocument doc = Loader.loadPDF(bytes)) {
            PDFTextStripper stripper = new PDFTextStripper();
            stripper.setSortByPosition(true);
            extracted = stripper.getText(doc);
            if (extracted.length() > 50_000) extracted = extracted.substring(0, 50_000);
            message = doc.isEncrypted()
                    ? "The PDF is stored, but it is encrypted so text could not be read. Enter questions manually after opening it."
                    : "PDF stored and text extracted for reference. OCR is not automatic: if the PDF is a scan, use the extracted text only after checking the original. No question is created or published until you enter it and an admin approves it.";
        } catch (Exception ex) {
            log.warn("PDF text extraction failed for {}: {}", name, ex.getMessage());
            message = "PDF stored, but text extraction failed. Open the PDF, enter the verified questions manually, and publish only after approval.";
        }
        stored.setStatus(extracted.isBlank() ? "UPLOADED" : "TEXT_EXTRACTED");
        uploadedFileRepository.save(stored);
        auditService.log(actor.getId(), actor.getEmail(), "UPLOAD_PDF", "UPLOADED_FILE", stored.getId().toString(),
                Map.of("fileName", name, "sizeBytes", bytes.length, "extractedCharacters", extracted.length()));
        return new PdfUploadResult(stored.getId(), name, bytes.length, extracted, extracted.length(), message);
    }
}
