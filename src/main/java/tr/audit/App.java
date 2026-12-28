package tr.audit;
import static tr.audit.Engine.*;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.dao.DuplicateKeyException;
import jakarta.servlet.http.HttpSession;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import java.util.*;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;

@SpringBootApplication
@RestController
@RequestMapping(value="/api",headers="X-AuditFlow=1")
public class App {
    public static void main(String[] args){SpringApplication.run(App.class,args);}
    final JdbcTemplate db;
    final ObjectMapper json;
    final Pbkdf2PasswordEncoder passwords=Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8();
    final String key=System.getenv("OPENAI_API_KEY");
    public App(JdbcTemplate db,ObjectMapper json){this.db=db;this.json=json;}
    record User(String login,String firm,String title,boolean manager,boolean ai){}
    record Account(String login,String password,String title){}
    record Item(String id,String title,String creator,long created){}
    static String id(){return UUID.randomUUID().toString();}
    static String title(String text){
        require(text!=null&&!text.isBlank()&&text.length()<=90,"1–90 karakterlik isim gir.");
        return text.strip();
    }
    @ExceptionHandler({IllegalArgumentException.class,DuplicateKeyException.class})
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    Map<String,String> error(Exception e){
        return Map.of("message",e instanceof DuplicateKeyException?"Bu kullanıcı adı alınmış.":e.getMessage());
    }
    User user(HttpSession session){
        User u=(User)session.getAttribute("u");
        if(u==null)throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return u;
    }
    void manager(User u){
        if(!u.manager)throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    }
    void log(User u,String detail){
        db.update("insert into events values(?,?,?,?)",u.firm,u.login,System.currentTimeMillis(),detail);
    }
    void add(Account a,String firm,boolean manager){
        require(a.login!=null&&a.login.matches("[a-z0-9._@-]{3,80}"),"Kullanıcı adı 3–80 karakter olmalı. Küçük İngilizce harfler, rakamlar ve . _ @ - kullan.");
        require(a.password!=null&&a.password.length()>=10&&a.password.length()<=120,"Şifre 10–120 karakter olmalı.");
        db.update("insert into members values(?,?,?,?)",a.login,passwords.encode(a.password),firm,manager);
    }
    @PostMapping("/register") @Transactional
    public User register(@RequestBody Account a,HttpSession s){
        String f=id();
        db.update("insert into firms values(?,?)",f,title(a.title));
        add(a,f,true);
        return login(a,s);
    }
    @PostMapping("/login")
    public User login(@RequestBody Account a,HttpSession s){
        var users=db.query("select m.*,f.title from members m join firms f on m.firm=f.id where login=?",
            (rs,n)->passwords.matches(a.password,rs.getString("secret"))?
            new User(a.login,rs.getString("firm"),rs.getString("title"),rs.getBoolean("manager"),key!=null&&!key.isBlank()):null,a.login);
        require(!users.isEmpty()&&users.getFirst()!=null,"Kullanıcı adı veya şifre hatalı.");
        var u=users.getFirst();s.setAttribute("u",u);log(u,"Oturum açıldı");return u;
    }
    @GetMapping("/me") User me(HttpSession s){return user(s);}
    @PostMapping("/logout") void logout(HttpSession s){s.invalidate();}
    @PostMapping("/members") @Transactional
    public void member(@RequestBody Account a,HttpSession s){
        var u=user(s);manager(u);add(a,u.firm,false);log(u,"Denetçi eklendi · "+a.login);
    }
    @GetMapping("/events") Object events(HttpSession s){
        var u=user(s);manager(u);
        return db.query("select * from events where firm=? order by created desc limit 100",
            (rs,n)->new Item("",rs.getString("detail"),rs.getString("actor"),rs.getLong("created")),u.firm);
    }
    @GetMapping("/reports") Object list(HttpSession s){
        return db.query("select id,title,creator,created from reports where firm=? order by created desc",
            (rs,n)->new Item(rs.getString(1),rs.getString(2),rs.getString(3),rs.getLong(4)),user(s).firm);
    }
    @PostMapping("/reports") @Transactional
    public Item report(@RequestBody Request r,HttpSession s)throws Exception{
        var u=user(s);var item=new Item(id(),title(r.title()),u.login,System.currentTimeMillis());
        String data=json.writeValueAsString(run(r));
        db.update("insert into reports values(?,?,?,?,?,?)",item.id,u.firm,item.title,u.login,item.created,data);
        log(u,"Mutabakat oluşturuldu · "+item.title);return item;
    }
    @GetMapping("/reports/{id}")
    Result result(@PathVariable("id") String id,HttpSession s)throws Exception{
        var rows=db.queryForList("select payload from reports where firm=? and id=?",String.class,user(s).firm,id);
        if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return json.readValue(rows.getFirst(),Result.class);
    }
    @DeleteMapping("/reports/{id}") @Transactional
    public void delete(@PathVariable("id") String id,HttpSession s){
        var u=user(s);manager(u);
        if(db.update("delete from reports where firm=? and id=?",u.firm,id)>0)log(u,"Mutabakat silindi · "+id);
    }
    @PostMapping("/pdf")
    List<String> pdf(@RequestParam("file") MultipartFile file,HttpSession s){
        user(s);
        try(var doc=Loader.loadPDF(file.getBytes())){
            require(doc.getNumberOfPages()<=20,"En fazla 20 sayfa yükle.");
            PDFTextStripper stripper=new PDFTextStripper();stripper.setSortByPosition(true);
            return stripper.getText(doc).lines().filter(l->!l.isBlank()).toList();
        }catch(java.io.IOException e){throw new IllegalArgumentException("PDF okunamadı.");}
    }
    @PostMapping("/reports/{id}/ai")
    Map<String,String> analyze(@PathVariable("id") String id,HttpSession s)throws Exception{
        var r=result(id,s);require(user(s).ai,"Sunucuda API anahtarı tanımlı değil.");
        var summary=Map.of("fatura",r.rows().size(),"bulgular",r.counts(),"farkli",r.rows().stream().filter(e->!e.flags().isEmpty()).count());
        String body=json.writeValueAsString(Map.of("model",System.getenv().getOrDefault("OPENAI_MODEL","gpt-4.1-mini"),"store",false,
            "input","Türkçe, en fazla 100 kelimede üç denetim adımı öner. Etiketler örtüşebilir. Hukuki sonuç çıkarma. Yalnız bu sayıları kullan: "+json.writeValueAsString(summary)));
        var req=HttpRequest.newBuilder(URI.create("https://api.openai.com/v1/responses")).timeout(Duration.ofSeconds(35))
            .header("Authorization","Bearer "+key).header("Content-Type","application/json").POST(HttpRequest.BodyPublishers.ofString(body)).build();
        try{
            var res=HttpClient.newHttpClient().send(req,HttpResponse.BodyHandlers.ofString());
            if(res.statusCode()==200)for(var output:json.readTree(res.body()).path("output"))for(var c:output.path("content"))
                if(c.path("type").asText().equals("output_text")){log(user(s),"Yapay zekâ analizi · "+id);return Map.of("text",c.path("text").asText());}
        }catch(java.io.IOException ignored){}
        throw new IllegalArgumentException("Model yanıt vermedi. Bağlantıyı, modeli ve kotayı kontrol et.");
    }
}
