package tr.audit;
import static tr.audit.Balances.*;
import static org.junit.jupiter.api.Assertions.*;
import java.util.List;
import org.junit.jupiter.api.Test;

class BalancesTest {
    Line line(String code,String amount){return new Line(code,"2026-11-30","","","",amount);}
    Report test(String kind,Line a,Line b){return compare(new Input("Test",kind,List.of(a),List.of(b)));}
    @Test void reversed(){assertEquals(0,test("current",line("A","10"),line("a","-10")).absolute());}
    @Test void sameSign(){assertEquals(2000,test("current",line("A","10"),line("A","10")).absolute());}
    @Test void bank(){assertEquals(-1,test("bank",line("A","9.99"),line("A","10")).rows().getFirst().difference());}
    @Test void missing(){var r=test("bank",line("A","0"),line("B","0"));assertEquals(0,r.paired());assertNull(r.rows().getFirst().difference());}
    @Test void duplicate(){var a=line("A","1");assertThrows(IllegalArgumentException.class,()->compare(new Input("x","bank",List.of(a,a),List.of(a))));}
    @Test void dates(){assertThrows(IllegalArgumentException.class,()->test("current",line("A","1"),new Line("A","2026-11-29","","","","-1")));}
    @Test void badClosing(){var x=new Line("A","2026-11-30","10","5","6","10");assertEquals(List.of("Defter kapanışı hatalı"),test("bank",x,line("A","10")).rows().getFirst().issues());}
    @Test void partial(){assertThrows(IllegalArgumentException.class,()->account(new Line("A","2026-11-30","10","","","10")));}
}
