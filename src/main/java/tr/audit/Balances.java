package tr.audit;

import static tr.audit.Engine.require;
import java.time.LocalDate;
import java.math.BigDecimal;
import java.util.*;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping(value="/api/balances",headers="X-AuditFlow=1")
public class Balances {
    final App app;
    final org.springframework.jdbc.core.JdbcTemplate db;
    final com.fasterxml.jackson.databind.ObjectMapper json;
    public Balances(App app,org.springframework.jdbc.core.JdbcTemplate db,com.fasterxml.jackson.databind.ObjectMapper json){this.app=app;this.db=db;this.json=json;}
    record Line(String code,String date,String opening,String debit,String credit,String closing){}
    record Input(String title,String kind,List<Line> ledger,List<Line> other){}
    record Account(long closing,Long opening,Long debit,Long credit,Long calculated){}
    record Row(String code,Account ledger,Account other,Long difference,List<String> issues){}
    record Report(String kind,String date,List<Row> rows,long absolute,int paired){}
    static String kind(String s){
        require("bank".equals(s)||"current".equals(s),"Kontrol türü geçersiz.");
        return s;
    }
    static long amount(String s){
        require(s!=null&&s.matches("-?[0-9]{1,10}([.,][0-9]{1,2})?"),"Tutarı binlik ayırıcı olmadan en fazla iki ondalıkla gir.");
        return new BigDecimal(s.replace(',','.')).movePointRight(2).longValueExact();
    }
    static Account account(Line l){
        long close=amount(l.closing);
        if("".equals(l.opening)&&"".equals(l.debit)&&"".equals(l.credit))
            return new Account(close,null,null,null,null);
        long start=amount(l.opening),debit=amount(l.debit),credit=amount(l.credit);
        require(debit>=0&&credit>=0,"Hareket toplamları negatif olamaz.");
        return new Account(close,start,debit,credit,start+debit-credit);
    }
    static Report compare(Input in){
        boolean bank=kind(in.kind).equals("bank");
        String date=null;
        Map<String,Account[]> grouped=new TreeMap<>();
        String[] labels={"Defter",bank?"Banka":"Karşı taraf"};
        for(int side=0;side<2;side++){
            List<Line> entries=side==0?in.ledger:in.other;
            require(entries!=null&&!entries.isEmpty()&&entries.size()<=2000,"Her listede 1–2.000 hesap olmalı.");
            int n=1;
            for(Line l:entries){
                n++;
                try {
                    require(l!=null&&l.code!=null&&l.date!=null,"Eksik kayıt.");
                    String code=l.code.strip().toUpperCase(Locale.ROOT);
                    require(code.matches("[A-Z0-9][A-Z0-9._/-]{0,49}"),"Hesap kodunu kontrol et.");
                    require(l.date.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}"),"Tarih YYYY-AA-GG biçiminde olmalı.");
                    LocalDate.parse(l.date);
                    if(date==null)date=l.date;
                    require(date.equals(l.date),"İki listenin tüm satırları aynı kapanış tarihine ait olmalı.");
                    var pair=grouped.computeIfAbsent(code,k->new Account[2]);
                    require(pair[side]==null,"Tekrarlanan hesap kodu: "+code+". Her hesap tek satır olmalı.");
                    pair[side]=account(l);
                }catch(java.time.DateTimeException|IllegalArgumentException e){
                    throw new IllegalArgumentException(labels[side]+" · Satır "+n+" · "+(e instanceof java.time.DateTimeException?"Geçersiz tarih.":e.getMessage()));
                }
            }
        }
        List<Row> rows=new ArrayList<>();
        int paired=0;long absolute=0;
        for(var entry:grouped.entrySet()){
            var pair=entry.getValue();
            List<String> issues=new ArrayList<>();
            for(int i=0;i<2;i++){
                var a=pair[i];
                if(a==null)issues.add(labels[i]+" kaydı yok");
                else if(a.calculated!=null&&a.calculated!=a.closing)issues.add(labels[i]+" kapanışı hatalı");
            }
            Long diff=null;
            if(pair[0]!=null&&pair[1]!=null){
                paired++;
                diff=pair[0].closing+(bank?-1:1)*pair[1].closing;
                absolute+=Math.abs(diff);
                if(diff!=0)issues.add("Bakiye farkı");
            }
            rows.add(new Row(entry.getKey(),pair[0],pair[1],diff,issues));
        }
        rows.sort(Comparator.comparing((Row r)->r.issues.isEmpty()));
        return new Report(in.kind,date,rows,absolute,paired);
    }
    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    Map<String,String> invalid(IllegalArgumentException e){return Map.of("message",e.getMessage());}

    @PostMapping @Transactional
    public App.Item save(@RequestBody Input in,HttpSession s)throws Exception{
        var u=app.user(s);
        var report=compare(in);
        var i=new App.Item(App.id(),App.title(in.title),u.login(),System.currentTimeMillis());
        db.update("insert into balances values(?,?,?,?,?,?,?)",i.id(),u.firm(),in.kind,i.title(),i.creator(),i.created(),json.writeValueAsString(report));
        app.log(u,("bank".equals(in.kind)?"Banka":"Cari")+" kontrolü · "+i.title());
        return i;
    }
    @GetMapping
    List<App.Item> list(@RequestParam("kind") String k,HttpSession s){
        return db.query("select id,title,creator,created from balances where firm=? and kind=? order by created desc",
            (rs,n)->new App.Item(rs.getString(1),rs.getString(2),rs.getString(3),rs.getLong(4)),app.user(s).firm(),kind(k));
    }
    @GetMapping("/{id}")
    Report get(@PathVariable("id") String id,HttpSession s)throws Exception{
        var rows=db.queryForList("select payload from balances where firm=? and id=?",String.class,app.user(s).firm(),id);
        if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return json.readValue(rows.getFirst(),Report.class);
    }
    @DeleteMapping("/{id}") @Transactional
    public void delete(@PathVariable("id") String id,HttpSession s){
        var u=app.user(s);app.manager(u);
        if(db.update("delete from balances where firm=? and id=?",u.firm(),id)>0)app.log(u,"Bakiye raporu silindi · "+id);
    }
}
