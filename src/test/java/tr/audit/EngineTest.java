package tr.audit;
import static tr.audit.Engine.*;
import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
import java.util.List;

class EngineTest {
    Invoice bill(String id,String value){return new Invoice("0123456789",id,value,"","","");}
    Result compare(Invoice a,Invoice b){return run(new Request("Example",List.of(a),List.of(b)));}
    @Test void exactMoney(){assertEquals(1,compare(bill("A","1,01"),bill("a","1")).net());}
    @Test void rejectFraction(){assertThrows(IllegalArgumentException.class,()->cents("1.234"));}
    @Test void separateCompanies(){
        assertEquals(2,compare(bill("A","1"),new Invoice("0123456788","A","1","","","")).rows().size());
    }
    @Test void negativeCredit(){assertEquals(-110,cents("-1.1"));}
    @Test void correctVat(){
        Invoice a=new Invoice("0123456789","A","1.26","1.05","20","0.21");
        assertTrue(compare(a,a).counts().isEmpty());
    }
    @Test void vatConflict(){
        Invoice a=new Invoice("0123456789","A","1.25","1.05","20","0.20");
        assertEquals(1,compare(a,a).counts().get("KDV kontrolü"));
    }
    @Test void duplicates(){
        var a=bill("ABC","20");
        assertEquals(2,run(new Request("x",List.of(a,a),List.of(a))).counts().size());
    }
    @Test void noCancellation(){
        var r=compare(bill("A","100"),bill("B","100"));
        assertEquals(0,r.net());assertEquals(20000,r.absolute());
    }
    @Test void emptyList(){assertThrows(IllegalArgumentException.class,()->run(new Request("a",List.of(),List.of())));}
}
