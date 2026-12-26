-- Check the final transaction state from both sides of the payment/void link.
-- Existing applied migration 011 stays unchanged.
CREATE CONSTRAINT TRIGGER commerce_payment_complete
 AFTER INSERT ON commerce_payment DEFERRABLE INITIALLY DEFERRED
 FOR EACH ROW EXECUTE FUNCTION commerce_check_sale();
CREATE CONSTRAINT TRIGGER commerce_void_complete
 AFTER INSERT ON commerce_void DEFERRABLE INITIALLY DEFERRED
 FOR EACH ROW EXECUTE FUNCTION commerce_check_sale();
